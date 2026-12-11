-- Release 64: = supabase/migrations/20261211300000_vaie-foundation.sql inside one transaction.
begin;
-- Release 64 (2026-12-11): Value Aqar Intelligence Engine — phase 1, the data foundation.
--   * user_events: what each visitor does (opened, how long, photos, video, share, save, compare, contact, search)
--     on listings, mall units, compounds and their units, projects and their units, investment opportunities.
--     A visitor is the random device id the site already keeps (va_dev); the account is attached only when signed in.
--   * track_events(): the site sends a batch; bots, floods, repeats and bad rows are refused and counted (vaie_daily).
--   * user_interest_profiles: per account (or per device before sign-in) — types, areas, purpose, finishing, payment
--     (each 0–100, relative to the strongest), the price band and the decision stage. Old activity fades (half-weight
--     after ~10 days). Rebuilt every 10 minutes by pg_cron only for visitors who did something new.
--   * Privacy: «خصّص تجربتي» off → set_personalization(false) deletes that person's activity and profile and stops
--     recording for the account. Activity is deleted after app_settings.vaie_retention_days (90).
--   * Switches in app_settings: vaie_tracking, vaie_profiles. Off = nothing recorded / rebuilt; the site is unchanged.
-- Nothing is shown to visitors yet (phase 2). Additive only; safe to re-run.

-- 1) Switches
alter table public.app_settings
  add column if not exists vaie_tracking boolean not null default true,
  add column if not exists vaie_profiles boolean not null default true,
  add column if not exists vaie_retention_days integer not null default 90;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_settings_vaie_retention_days') then
    alter table public.app_settings add constraint app_settings_vaie_retention_days check (vaie_retention_days between 30 and 365);
  end if;
end $$;

-- 2) Events (service only: nobody reads them through the API)
create table if not exists public.user_events (
  id bigint generated always as identity primary key,
  device text not null check (device ~ '^[A-Za-z0-9_-]{8,64}$'),
  user_id uuid,
  event text not null check (event in ('view','dwell','photos','video','share','save','unsave','compare','contact','search')),
  item_kind text not null check (item_kind in ('property','compound','compound_unit','project','project_unit','mall','opportunity','search')),
  item_id uuid,
  value jsonb not null default '{}'::jsonb check (pg_column_size(value) <= 600),
  created_at timestamptz not null default now()
);
create index if not exists user_events_time on public.user_events (created_at);
create index if not exists user_events_device on public.user_events (device, created_at desc);
create index if not exists user_events_user on public.user_events (user_id, created_at desc) where user_id is not null;
alter table public.user_events enable row level security;
grant all on public.user_events to service_role;

-- Accepted / refused per day (data quality for the admin).
create table if not exists public.vaie_daily (
  day date primary key,
  accepted integer not null default 0,
  bot integer not null default 0,
  flood integer not null default 0,
  repeat integer not null default 0,
  bad integer not null default 0
);
alter table public.vaie_daily enable row level security;
grant all on public.vaie_daily to service_role;

-- Accounts that turned personalisation off.
create table if not exists public.vaie_optouts (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.vaie_optouts enable row level security;
grant all on public.vaie_optouts to service_role;

-- 3) Interest profiles. key = 'u:<user id>' or 'd:<device>'.
create table if not exists public.user_interest_profiles (
  key text primary key check (key ~ '^(u:[0-9a-f-]{36}|d:[A-Za-z0-9_-]{8,64})$'),
  user_id uuid,
  device text,
  types jsonb not null default '{}'::jsonb,
  areas jsonb not null default '{}'::jsonb,
  purposes jsonb not null default '{}'::jsonb,
  finishing jsonb not null default '{}'::jsonb,
  pay jsonb not null default '{}'::jsonb,
  kinds jsonb not null default '{}'::jsonb,
  price_low numeric,
  price_high numeric,
  stage text not null default 'browsing' check (stage in ('browsing','exploring','interested','comparing','ready')),
  recent jsonb not null default '[]'::jsonb,
  events_30d integer not null default 0,
  last_event_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists user_interest_profiles_user on public.user_interest_profiles (user_id) where user_id is not null;
create index if not exists user_interest_profiles_updated on public.user_interest_profiles (updated_at);
alter table public.user_interest_profiles enable row level security;
grant all on public.user_interest_profiles to service_role;

-- 4) The site sends events here: [{e, k, id, v}] (event, item kind, item id, value), at most 40 per call.
create or replace function public.track_events(_device text, _events jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Africa/Cairo')::date;
  uid uuid := auth.uid(); ua text; x jsonb; ev text; kd text; iid uuid; val jsonb;
  ok int := 0; n_bot int := 0; n_flood int := 0; n_rep int := 0; n_bad int := 0; recent int; total int;
begin
  if not coalesce((select vaie_tracking from public.app_settings limit 1), false) then return 0; end if;
  if _device is null or _device !~ '^[A-Za-z0-9_-]{8,64}$' or _events is null or jsonb_typeof(_events) <> 'array' then return 0; end if;
  total := least(jsonb_array_length(_events), 40);
  if total = 0 then return 0; end if;
  if uid is not null and exists (select 1 from public.vaie_optouts o where o.user_id = uid) then return 0; end if;

  -- Bots: the browser's user agent (PostgREST passes the request headers). No header = a server call: allowed.
  begin ua := lower(coalesce(current_setting('request.headers', true)::json ->> 'user-agent', ''));
  exception when others then ua := ''; end;
  if ua ~ '(bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|preview|python|curl|wget|httpclient|phantom|selenium|puppeteer|playwright)' then
    n_bot := total;
  else
    -- Floods: more than 120 events a minute from one device is not a person.
    select count(*) into recent from public.user_events where device = _device and created_at > now() - interval '1 minute';
    for x in select value from jsonb_array_elements(_events) with ordinality t(value, i) where i <= 40 loop
      if recent + ok >= 120 then n_flood := n_flood + 1; continue; end if;
      ev := x ->> 'e'; kd := x ->> 'k'; val := coalesce(x -> 'v', '{}'::jsonb);
      iid := case when coalesce(x ->> 'id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (x ->> 'id')::uuid end;
      if ev is null or ev not in ('view','dwell','photos','video','share','save','unsave','compare','contact','search')
         or kd is null or kd not in ('property','compound','compound_unit','project','project_unit','mall','opportunity','search')
         or (ev = 'search') <> (kd = 'search') or (ev <> 'search' and iid is null)
         or jsonb_typeof(val) <> 'object' or pg_column_size(val) > 600 then
        n_bad := n_bad + 1; continue;
      end if;
      -- Keep only the numbers that mean something, within sane limits.
      if ev = 'dwell' then
        if coalesce(val ->> 's', '') !~ '^\d{1,5}$' or (val ->> 's')::int < 3 then n_bad := n_bad + 1; continue; end if;
        val := jsonb_build_object('s', least((val ->> 's')::int, 1800));
      elsif ev = 'photos' then
        val := jsonb_build_object('n', least(greatest(coalesce(nullif(regexp_replace(val ->> 'n', '\D', '', 'g'), '')::int, 1), 1), 30));
      elsif ev <> 'search' then
        val := '{}'::jsonb;
      end if;
      -- Repeats: the same action on the same item from the same device within 30 seconds counts once.
      if ev in ('view','save','unsave','compare','share','contact','video','search') and exists (
        select 1 from public.user_events e where e.device = _device and e.event = ev and e.created_at > now() - interval '30 seconds'
          and e.item_id is not distinct from iid and (ev <> 'search' or e.value = val)) then
        n_rep := n_rep + 1; continue;
      end if;
      insert into public.user_events (device, user_id, event, item_kind, item_id, value) values (_device, uid, ev, kd, iid, val);
      ok := ok + 1;
    end loop;
  end if;

  insert into public.vaie_daily (day, accepted, bot, flood, repeat, bad) values (d, ok, n_bot, n_flood, n_rep, n_bad)
  on conflict (day) do update set accepted = vaie_daily.accepted + excluded.accepted, bot = vaie_daily.bot + excluded.bot,
    flood = vaie_daily.flood + excluded.flood, repeat = vaie_daily.repeat + excluded.repeat, bad = vaie_daily.bad + excluded.bad;
  return ok;
end $$;
revoke execute on function public.track_events(text, jsonb) from public;
grant execute on function public.track_events(text, jsonb) to anon, authenticated;

-- 5) After sign-in: this device's earlier activity becomes the account's.
create or replace function public.link_my_device(_device text)
returns integer language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null or _device is null or _device !~ '^[A-Za-z0-9_-]{8,64}$' then return 0; end if;
  if exists (select 1 from public.vaie_optouts o where o.user_id = uid) then return 0; end if;
  update public.user_events set user_id = uid where device = _device and user_id is null;
  get diagnostics n = row_count;
  if n > 0 then
    delete from public.user_interest_profiles where key = 'd:' || _device;
    update public.user_interest_profiles set updated_at = '-infinity' where key = 'u:' || uid;
  end if;
  return n;
end $$;
revoke execute on function public.link_my_device(text) from public, anon;
grant execute on function public.link_my_device(text) to authenticated;

-- 6) «خصّص تجربتي». Off: delete this person's activity and profile (device + account) and stop for the account.
create or replace function public.set_personalization(_on boolean, _device text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); dev text := case when _device ~ '^[A-Za-z0-9_-]{8,64}$' then _device end;
begin
  if _on is null then raise exception 'missing choice' using errcode = '22023'; end if;
  if _on then
    if uid is not null then delete from public.vaie_optouts where user_id = uid; end if;
    return true;
  end if;
  if uid is not null then
    insert into public.vaie_optouts (user_id) values (uid) on conflict do nothing;
    delete from public.user_events where user_id = uid;
    delete from public.user_interest_profiles where key = 'u:' || uid;
  end if;
  if dev is not null then
    delete from public.user_events where device = dev and (user_id is null or user_id = uid);
    delete from public.user_interest_profiles where key = 'd:' || dev;
  end if;
  return false;
end $$;
revoke execute on function public.set_personalization(boolean, text) from public;
grant execute on function public.set_personalization(boolean, text) to anon, authenticated;

-- Whether the signed-in account turned it off (the device choice lives in the browser).
create or replace function public.my_personalization()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is null or not exists (select 1 from public.vaie_optouts where user_id = auth.uid())
$$;
revoke execute on function public.my_personalization() from public;
grant execute on function public.my_personalization() to anon, authenticated;

-- 7) The visitor's own profile (the account's when signed in, else the device's). Used by phase 2.
create or replace function public.my_interest_profile(_device text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'user_id' - 'device' - 'key'
  from public.user_interest_profiles p
  where p.key = case when auth.uid() is not null then 'u:' || auth.uid()
                     when _device ~ '^[A-Za-z0-9_-]{8,64}$' then 'd:' || _device end
$$;
revoke execute on function public.my_interest_profile(text) from public;
grant execute on function public.my_interest_profile(text) to anon, authenticated;

-- 8) Weight of one event before fading.
create or replace function public.vaie_event_weight(_event text, _value jsonb)
returns numeric language sql immutable set search_path = public as $$
  select case _event
    when 'view' then 1
    when 'dwell' then least(coalesce((_value ->> 's')::numeric, 0) / 30.0, 4)
    when 'photos' then least(coalesce((_value ->> 'n')::numeric, 1) * 0.3, 2)
    when 'video' then 1.5
    when 'share' then 2
    when 'save' then 3
    when 'unsave' then -3
    when 'compare' then 2.5
    when 'contact' then 5
    when 'search' then 1.5
    else 0 end
$$;

-- 9) Rebuild the profiles of visitors who did something since their profile was last built.
create or replace function public.vaie_refresh_profiles(_limit integer default 500)
returns integer language plpgsql security definer set search_path = public as $$
declare ret int := coalesce((select vaie_retention_days from public.app_settings limit 1), 90); n int;
begin
  drop table if exists pg_temp.vaie_keys, pg_temp.vaie_f;
  create temp table vaie_keys on commit drop as
    select x.k, x.uid, x.dev from (
      select coalesce('u:' || e.user_id::text, 'd:' || e.device) k, e.user_id uid,
             case when e.user_id is null then e.device end dev, max(e.created_at) m
      from public.user_events e where e.created_at > now() - interval '2 days' group by 1, 2, 3) x
    left join public.user_interest_profiles p on p.key = x.k
    where p.updated_at is null or p.updated_at < x.m
    order by x.m limit greatest(_limit, 1);
  if not exists (select 1 from vaie_keys) then return 0; end if;

  -- Every event of those visitors with what it says about them (type, area, purpose, price, finishing, payment).
  create temp table vaie_f on commit drop as
    with ev as (
      select k.k, e.event, e.item_kind, e.item_id, e.value, e.created_at,
             public.vaie_event_weight(e.event, e.value) * exp(-extract(epoch from now() - e.created_at) / 86400.0 / 14) w
      from vaie_keys k join public.user_events e on e.user_id = k.uid
      where k.uid is not null and e.created_at > now() - make_interval(days => ret)
      union all
      select k.k, e.event, e.item_kind, e.item_id, e.value, e.created_at,
             public.vaie_event_weight(e.event, e.value) * exp(-extract(epoch from now() - e.created_at) / 86400.0 / 14)
      from vaie_keys k join public.user_events e on e.device = k.dev and e.user_id is null
      where k.uid is null and e.created_at > now() - make_interval(days => ret))
    select ev.*,
      nullif(coalesce(p.type, cu.unit_type, pu.unit_type, case when ev.event = 'search' then ev.value ->> 'type' end), '') typ,
      nullif(coalesce(p.area, c.area, c2.area, pr.area, pr2.area, o.area, case when ev.event = 'search' then ev.value ->> 'area' end), '') ar,
      nullif(coalesce(p.status, case when ev.item_kind in ('compound','compound_unit','project','project_unit') then 'بيع' end,
                      case when ev.event = 'search' then ev.value ->> 'status' end), '') pur,
      nullif(coalesce(p.finishing, cu.finishing, case when ev.event = 'search' then ev.value ->> 'finishing' end), '') fin,
      case when p.payment_method in ('installment','both') or coalesce(c.installment_years, c2.installment_years, 0) > 0
                or pr.payment_plans is not null or pr2.payment_plans is not null then 'installment'
           when p.payment_method = 'cash' then 'cash'
           when ev.event = 'search' and ev.value ->> 'pay' in ('installment','cash') then ev.value ->> 'pay' end pay,
      case when ev.event = 'search' then
             array_remove(array[nullif(regexp_replace(coalesce(ev.value ->> 'min', ''), '\D', '', 'g'), '')::numeric,
                                nullif(regexp_replace(coalesce(ev.value ->> 'max', ''), '\D', '', 'g'), '')::numeric], null)
           else array_remove(array[nullif(coalesce(p.price, cu.price, pu.price), 0)], null) end prices
    from ev
    left join public.properties p on ev.item_kind = 'property' and p.id = ev.item_id
    left join public.compound_units cu on ev.item_kind = 'compound_unit' and cu.id = ev.item_id
    left join public.compounds c on c.id = cu.compound_id
    left join public.compounds c2 on ev.item_kind = 'compound' and c2.id = ev.item_id
    left join public.project_units pu on ev.item_kind = 'project_unit' and pu.id = ev.item_id
    left join public.projects pr on pr.id = pu.project_id
    left join public.projects pr2 on ev.item_kind = 'project' and pr2.id = ev.item_id
    left join public.investment_opportunities o on ev.item_kind = 'opportunity' and o.id = ev.item_id;

  with dims as (
    select k, 'types' d, typ v, sum(w) s from vaie_f where typ is not null group by 1, 2, 3
    union all select k, 'areas', ar, sum(w) from vaie_f where ar is not null group by 1, 2, 3
    union all select k, 'purposes', pur, sum(w) from vaie_f where pur is not null group by 1, 2, 3
    union all select k, 'finishing', fin, sum(w) from vaie_f where fin is not null group by 1, 2, 3
    union all select k, 'pay', pay, sum(w) from vaie_f where pay is not null group by 1, 2, 3
    union all select k, 'kinds', item_kind, sum(w) from vaie_f where item_kind <> 'search' group by 1, 2, 3),
  ranked as (
    select k, d, v, s, max(s) over (partition by k, d) top, row_number() over (partition by k, d order by s desc, v) rn from dims where s > 0),
  objs as (
    select k, d, jsonb_object_agg(v, greatest(1, round(100 * s / top))::int) o from ranked where rn <= 8 group by 1, 2),
  price as (
    select k, percentile_cont(0.2) within group (order by pr) lo, percentile_cont(0.8) within group (order by pr) hi
    from vaie_f, unnest(prices) pr where w > 0 group by 1),
  rep as (
    select k, item_id, count(*) filter (where event = 'view') v from vaie_f where item_id is not null and created_at > now() - interval '30 days' group by 1, 2),
  st as (
    select f.k, count(*) n30,
      count(*) filter (where event = 'contact') contacts, count(*) filter (where event = 'compare') compares,
      count(*) filter (where event = 'save') saves, count(distinct item_id) filter (where event = 'view') items,
      coalesce(max((value ->> 's')::int) filter (where event = 'dwell'), 0) dwell,
      coalesce((select max(r.v) from rep r where r.k = f.k), 0) repeats
    from vaie_f f where created_at > now() - interval '30 days' group by 1),
  rec as (
    select k, jsonb_agg(jsonb_build_object('k', item_kind, 'id', item_id) order by last desc) r from (
      select k, item_kind, item_id, max(created_at) last, row_number() over (partition by k order by max(created_at) desc) rn
      from vaie_f where item_id is not null and event in ('view','dwell','photos','video','save','compare','contact')
      group by 1, 2, 3) x where rn <= 12 group by 1),
  lastev as (select k, max(created_at) m from vaie_f group by 1)
  insert into public.user_interest_profiles as up (key, user_id, device, types, areas, purposes, finishing, pay, kinds,
      price_low, price_high, stage, recent, events_30d, last_event_at, updated_at)
  select k.k, k.uid, k.dev,
    coalesce((select o from objs where objs.k = k.k and d = 'types'), '{}'),
    coalesce((select o from objs where objs.k = k.k and d = 'areas'), '{}'),
    coalesce((select o from objs where objs.k = k.k and d = 'purposes'), '{}'),
    coalesce((select o from objs where objs.k = k.k and d = 'finishing'), '{}'),
    coalesce((select o from objs where objs.k = k.k and d = 'pay'), '{}'),
    coalesce((select o from objs where objs.k = k.k and d = 'kinds'), '{}'),
    round(pr.lo), round(pr.hi),
    case when coalesce(st.contacts, 0) > 0 then 'ready'
         when coalesce(st.compares, 0) > 0 or coalesce(st.saves, 0) >= 2 then 'comparing'
         when coalesce(st.saves, 0) >= 1 or coalesce(st.repeats, 0) >= 2 or coalesce(st.dwell, 0) >= 60 then 'interested'
         when coalesce(st.items, 0) >= 5 then 'exploring'
         else 'browsing' end,
    coalesce(rec.r, '[]'), coalesce(st.n30, 0), le.m, now()
  from vaie_keys k
  left join price pr on pr.k = k.k left join st on st.k = k.k left join rec on rec.k = k.k left join lastev le on le.k = k.k
  on conflict (key) do update set user_id = excluded.user_id, device = excluded.device, types = excluded.types, areas = excluded.areas,
    purposes = excluded.purposes, finishing = excluded.finishing, pay = excluded.pay, kinds = excluded.kinds,
    price_low = excluded.price_low, price_high = excluded.price_high, stage = excluded.stage, recent = excluded.recent,
    events_30d = excluded.events_30d, last_event_at = excluded.last_event_at, updated_at = excluded.updated_at;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.vaie_refresh_profiles(integer) from public, anon, authenticated;
grant execute on function public.vaie_refresh_profiles(integer) to service_role;

-- 10) The 10-minute job: rebuild changed profiles, then delete old activity. Logged in job_runs.
create or replace function public.vaie_run()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; built int := 0; gone int := 0; run_id bigint; res jsonb;
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  select vaie_profiles, vaie_retention_days into s from public.app_settings limit 1;
  insert into public.job_runs (job) values ('vaie_run') returning id into run_id;
  begin
    if coalesce(s.vaie_profiles, false) then built := public.vaie_refresh_profiles(500); end if;
    delete from public.user_events where id in (
      select id from public.user_events where created_at < now() - make_interval(days => coalesce(s.vaie_retention_days, 90)) limit 20000);
    get diagnostics gone = row_count;
    delete from public.user_interest_profiles where updated_at < now() - interval '180 days' and coalesce(last_event_at, updated_at) < now() - interval '180 days';
    delete from public.vaie_daily where day < (now() at time zone 'Africa/Cairo')::date - 400;
    res := jsonb_build_object('profiles', built, 'deleted_events', gone);
    update public.job_runs set finished_at = now(), result = res where id = run_id;
  exception when others then
    update public.job_runs set finished_at = now(), error = left(sqlerrm, 500) where id = run_id;
    perform public.log_app_error('server', left('vaie_run: ' || sqlerrm, 500), '', 'pg_cron vaie_run', '');
    res := jsonb_build_object('error', sqlerrm);
  end;
  delete from public.job_runs where job = 'vaie_run' and started_at < now() - interval '7 days';
  return res;
end $$;
revoke execute on function public.vaie_run() from public, anon, authenticated;
grant execute on function public.vaie_run() to service_role;

-- 11) Admin / staff: data quality (accepted and refused per day, visitors, profiles by stage).
create or replace function public.vaie_quality(_days integer default 14)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since date := (now() at time zone 'Africa/Cairo')::date - least(greatest(coalesce(_days, 14), 1), 90) + 1;
begin
  if not (public.has_role(auth.uid(), 'admin') or public.is_staff()) then raise exception 'للإدارة بس' using errcode = '42501'; end if;
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(to_jsonb(v) order by v.day) from public.vaie_daily v where v.day >= since), '[]'),
    'devices', (select count(distinct device) from public.user_events where created_at >= since),
    'accounts', (select count(distinct user_id) from public.user_events where created_at >= since and user_id is not null),
    'events', (select count(*) from public.user_events where created_at >= since),
    'by_event', coalesce((select jsonb_object_agg(event, n) from (select event, count(*) n from public.user_events where created_at >= since group by 1) x), '{}'),
    'stages', coalesce((select jsonb_object_agg(stage, n) from (select stage, count(*) n from public.user_interest_profiles group by 1) x), '{}'),
    'last_run', (select to_jsonb(j) - 'id' from public.job_runs j where job = 'vaie_run' order by started_at desc limit 1));
end $$;
revoke execute on function public.vaie_quality(integer) from public, anon;
grant execute on function public.vaie_quality(integer) to authenticated;

-- 12) Every 10 minutes (where pg_cron exists — Lovable Cloud; skipped in local test databases).
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron not available: %', sqlerrm;
  end;
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'vaie-profiles';
    perform cron.schedule('vaie-profiles', '*/10 * * * *', 'select public.vaie_run()');
  end if;
end $$;
commit;
