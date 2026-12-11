-- Release 67 (apply after release 66): VAIE phase 4 — also-viewed, smart notifications, A/B tests.
begin;

-- VAIE phase 4 (release 67): «اللي شافوا ده شافوا كمان», smart notifications with limits, and A/B tests of the
-- ranking weights. Everything runs in batches inside vaie_run() (pg_cron, every 10 minutes); visitors' pages only read
-- small ready-made answers. Switches: app_settings.vaie_also, vaie_notify; an A/B test runs only while vaie_ab is set.

-- 0) Settings, the user's own switch, the new notification type
alter table public.app_settings
  add column if not exists vaie_also boolean not null default true,
  add column if not exists vaie_notify boolean not null default true,
  add column if not exists vaie_notify_daily smallint not null default 1,
  add column if not exists vaie_notify_weekly smallint not null default 4,
  add column if not exists vaie_quiet_from smallint not null default 22,
  add column if not exists vaie_quiet_to smallint not null default 9,
  add column if not exists vaie_ab jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_settings_vaie_notify_limits') then
    alter table public.app_settings add constraint app_settings_vaie_notify_limits check (
      vaie_notify_daily between 0 and 5 and vaie_notify_weekly between 0 and 20
      and vaie_quiet_from between 0 and 23 and vaie_quiet_to between 0 and 23);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'app_settings_vaie_ab') then
    alter table public.app_settings add constraint app_settings_vaie_ab check (jsonb_typeof(vaie_ab) = 'object');
  end if;
end $$;

alter table public.notification_preferences add column if not exists smart_enabled boolean not null default true;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('saved_search_match','new_inquiry','new_request','broker_reply','request_status','admin','new_message','smart'));

-- Small bookkeeping for the batches (last night's rebuild, the new-units watermark).
create table if not exists public.vaie_state (
  key text primary key,
  at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.vaie_state enable row level security;
grant all on public.vaie_state to service_role;

-- Saves of one unit by signed-in visitors (who follows it), read by the notification triggers.
create index if not exists user_events_saves on public.user_events (item_id, user_id, created_at desc)
  where user_id is not null and event in ('save','unsave');

-- 1) «اللي شافوا ده شافوا كمان»: units seen by the same visitors (at least 3 different devices, so nobody's own
-- trail can be read from it), 8 per unit, rebuilt once a night from the last 60 days.
create table if not exists public.vaie_also (
  item_id uuid not null,
  other_id uuid not null,
  score real not null,
  rnk smallint not null,
  primary key (item_id, other_id)
);
alter table public.vaie_also enable row level security;
grant all on public.vaie_also to service_role;

create or replace function public.vaie_refresh_also()
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.vaie_also where true;
  with v as (
    select distinct device, item_id from public.user_events
    where event in ('view','save','compare','contact') and item_id is not null
      and item_kind in ('property','compound_unit','project_unit') and created_at > now() - interval '60 days'),
  -- One unit says nothing; someone who opened hundreds is a crawler or an agent: both left out.
  w as (select device from v group by device having count(*) between 2 and 60),
  vv as (select v.* from v join w using (device)),
  cnt as (select item_id, count(*) c from vv group by 1),
  pr as (select a.item_id i, b.item_id j, count(*) co from vv a join vv b on a.device = b.device and a.item_id <> b.item_id
         group by 1, 2 having count(*) >= 3),
  sc as (select pr.i, pr.j, pr.co / sqrt(ci.c::numeric * cj.c) s from pr join cnt ci on ci.item_id = pr.i join cnt cj on cj.item_id = pr.j),
  rk as (select i, j, s, row_number() over (partition by i order by s desc, j) rn from sc)
  insert into public.vaie_also (item_id, other_id, score, rnk)
  select i, j, round(s, 4), rn from rk where rn <= 8;
  get diagnostics n = row_count;
  insert into public.vaie_state (key, at) values ('also', now()) on conflict (key) do update set at = now(), updated_at = now();
  return n;
end $$;
revoke execute on function public.vaie_refresh_also() from public, anon, authenticated;
grant execute on function public.vaie_refresh_also() to service_role;

-- Public: ids only (the page shows them from its cached list, which already drops sold / hidden units).
create or replace function public.vaie_also_viewed(_id uuid)
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(a.other_id order by a.rnk), '{}') from public.vaie_also a
  where a.item_id = _id and coalesce((select s.vaie_also from public.app_settings s limit 1), false)
$$;
revoke execute on function public.vaie_also_viewed(uuid) from public;
grant execute on function public.vaie_also_viewed(uuid) to anon, authenticated;

-- 2) Smart notifications. Changes are queued by triggers (cheap); vaie_run sends them with the limits:
-- at most vaie_notify_daily a day and vaie_notify_weekly a week per person, nothing in quiet hours (Cairo),
-- the same unit and reason once in 14 days, and nothing to whoever turned «اقتراحات ذكية» off.
create table if not exists public.vaie_notify_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  kind text not null check (kind in ('price_drop','back','new_match')),
  item_id uuid not null,
  title text not null check (char_length(title) <= 120),
  message text not null check (char_length(message) <= 300),
  url text not null check (char_length(url) <= 300),
  created_at timestamptz not null default now(),
  unique (user_id, kind, item_id)
);
alter table public.vaie_notify_queue enable row level security;
grant all on public.vaie_notify_queue to service_role;

create table if not exists public.vaie_notify_log (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  kind text not null,
  item_id uuid not null,
  sent_at timestamptz not null default now()
);
create index if not exists vaie_notify_log_user on public.vaie_notify_log (user_id, sent_at desc);
alter table public.vaie_notify_log enable row level security;
grant all on public.vaie_notify_log to service_role;

-- Who follows a unit: the listing in their favourites, or (any kind of unit) saved and not unsaved since.
create or replace function public.vaie_followers(_id uuid)
returns table (user_id uuid) language sql stable security definer set search_path = public as $$
  select f.user_id from public.favorites f where f.property_id = _id
  union
  select x.user_id from (
    select distinct on (e.user_id) e.user_id, e.event from public.user_events e
    where e.item_id = _id and e.user_id is not null and e.event in ('save','unsave')
    order by e.user_id, e.created_at desc) x
  where x.event = 'save'
$$;
revoke execute on function public.vaie_followers(uuid) from public, anon, authenticated;
grant execute on function public.vaie_followers(uuid) to service_role;

create or replace function public.vaie_queue_followers(_kind text, _id uuid, _title text, _message text, _url text, _owner uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.vaie_notify_queue (user_id, kind, item_id, title, message, url)
  select f.user_id, _kind, _id, left(_title, 120), left(_message, 300), left(_url, 300)
  from public.vaie_followers(_id) f where f.user_id is distinct from _owner
  on conflict (user_id, kind, item_id) do update set title = excluded.title, message = excluded.message, created_at = now()
$$;
revoke execute on function public.vaie_queue_followers(text, uuid, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.vaie_money(_n numeric)
returns text language sql immutable as $$ select to_char(_n, 'FM999,999,999,990') || ' ج.م' $$;

-- Listings (and mall units): a real price drop (3% or more) or back on offer, only while public.
create or replace function public.properties_vaie_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if not coalesce((select vaie_notify from public.app_settings limit 1), false) then return null; end if;
  if new.review_status <> 'approved' or new.is_demo or coalesce(new.availability, 'available') <> 'available' then return null; end if;
  begin
    select b.user_id into owner from public.brokers b where b.id = new.broker_id;
    if coalesce(old.price, 0) > 0 and coalesce(new.price, 0) > 0 and new.price <= old.price * 0.97 then
      perform public.vaie_queue_followers('price_drop', new.id, 'نزل سعر عقار في مفضلتك',
        format('%s — بقى %s بدل %s', new.title, public.vaie_money(new.price), public.vaie_money(old.price)), '/properties/' || new.id, owner);
    end if;
    if coalesce(old.availability, 'available') in ('reserved','sold') then
      perform public.vaie_queue_followers('back', new.id, 'عقار في مفضلتك رجع متاح', new.title || ' — ' || public.vaie_money(new.price),
        '/properties/' || new.id, owner);
    end if;
  exception when others then
    perform public.log_app_error('server', left('properties_vaie_notify: ' || sqlerrm, 500), '', 'vaie', '');
  end;
  return null;
end $$;
revoke execute on function public.properties_vaie_notify() from public, anon, authenticated;
drop trigger if exists properties_vaie_notify on public.properties;
create trigger properties_vaie_notify after update of price, availability on public.properties
  for each row when (old.price is distinct from new.price or old.availability is distinct from new.availability)
  execute function public.properties_vaie_notify();

-- Compound / project price-list units: the same two reasons.
create or replace function public.units_vaie_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare place text; url text;
begin
  if not coalesce((select vaie_notify from public.app_settings limit 1), false) or new.status <> 'available' then return null; end if;
  begin
    if tg_table_name = 'compound_units' then
      select c.name into place from public.compounds c where c.id = new.compound_id and c.is_active and c.review_status = 'approved';
      url := '/compounds/' || new.compound_id;
    else
      select p.name into place from public.projects p where p.id = new.project_id and p.review_status = 'approved';
      url := '/projects/' || new.project_id;
    end if;
    if place is null then return null; end if;
    if coalesce(old.price, 0) > 0 and coalesce(new.price, 0) > 0 and new.price <= old.price * 0.97 then
      perform public.vaie_queue_followers('price_drop', new.id, 'نزل سعر وحدة حفظتها',
        format('%s في %s — بقت %s بدل %s', new.unit_type, place, public.vaie_money(new.price), public.vaie_money(old.price)), url, null);
    end if;
    if old.status in ('reserved','sold','unavailable') then
      perform public.vaie_queue_followers('back', new.id, 'وحدة حفظتها رجعت متاحة',
        format('%s في %s%s', new.unit_type, place, case when coalesce(new.price, 0) > 0 then ' — ' || public.vaie_money(new.price) else '' end), url, null);
    end if;
  exception when others then
    perform public.log_app_error('server', left('units_vaie_notify: ' || sqlerrm, 500), '', 'vaie', '');
  end;
  return null;
end $$;
revoke execute on function public.units_vaie_notify() from public, anon, authenticated;
drop trigger if exists compound_units_vaie_notify on public.compound_units;
create trigger compound_units_vaie_notify after update of price, status on public.compound_units
  for each row when (old.price is distinct from new.price or old.status is distinct from new.status)
  execute function public.units_vaie_notify();
drop trigger if exists project_units_vaie_notify on public.project_units;
create trigger project_units_vaie_notify after update of price, status on public.project_units
  for each row when (old.price is distinct from new.price or old.status is distinct from new.status)
  execute function public.units_vaie_notify();

-- New developer units (compounds and projects) that fit a signed-in visitor's interests: same type and area among
-- their strongest, price inside their range. Only accounts active in the last 30 days with real activity.
create or replace function public.vaie_queue_matches(_limit integer default 2000)
returns integer language plpgsql security definer set search_path = public as $$
declare since timestamptz; upto timestamptz := now(); n int;
begin
  select at into since from public.vaie_state where key = 'matches';
  insert into public.vaie_state (key, at) values ('matches', upto) on conflict (key) do update set at = upto, updated_at = now();
  if since is null then return 0; end if; -- first run: start from now, no backlog
  with u as (
    select cu.id, cu.unit_type, cu.price, c.name place, c.area, '/compounds/' || c.id url
    from public.compound_units cu join public.compounds c on c.id = cu.compound_id
    where cu.created_at > since and cu.created_at <= upto and cu.status = 'available' and c.is_active and c.review_status = 'approved'
    union all
    select pu.id, pu.unit_type, pu.price, p.name, p.area, '/projects/' || p.id
    from public.project_units pu join public.projects p on p.id = pu.project_id
    where pu.created_at > since and pu.created_at <= upto and pu.status = 'available' and p.review_status = 'approved'),
  m as (
    select pf.user_id, u.* from u join public.user_interest_profiles pf
      on pf.user_id is not null and pf.last_event_at > now() - interval '30 days' and pf.events_30d >= 5
     and coalesce((pf.types ->> u.unit_type)::int, 0) >= 50 and coalesce((pf.areas ->> u.area)::int, 0) >= 50
     and (coalesce(u.price, 0) = 0 or pf.price_low is null
          or u.price between pf.price_low * 0.85 and coalesce(pf.price_high, pf.price_low) * 1.15)
    where not exists (select 1 from public.vaie_optouts o where o.user_id = pf.user_id)
    limit greatest(_limit, 1))
  insert into public.vaie_notify_queue (user_id, kind, item_id, title, message, url)
  select user_id, 'new_match', id, 'وحدة جديدة تناسب اهتمامك',
    left(format('%s في %s%s', unit_type, place, case when coalesce(price, 0) > 0 then ' — ' || public.vaie_money(price) else '' end), 300), url
  from m
  on conflict (user_id, kind, item_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.vaie_queue_matches(integer) from public, anon, authenticated;
grant execute on function public.vaie_queue_matches(integer) to service_role;

-- Sends what is due: one per person per run, the most useful reason first (price drop, back on offer, new unit).
create or replace function public.vaie_send_notifications()
returns integer language plpgsql security definer set search_path = public as $$
declare s record; q record; hr int := extract(hour from now() at time zone 'Africa/Cairo'); quiet boolean; sent int := 0; d int; w int;
begin
  select vaie_notify, vaie_notify_daily, vaie_notify_weekly, vaie_quiet_from, vaie_quiet_to into s from public.app_settings limit 1;
  delete from public.vaie_notify_queue where created_at < now() - interval '3 days';
  delete from public.vaie_notify_log where sent_at < now() - interval '60 days';
  if not coalesce(s.vaie_notify, false) then delete from public.vaie_notify_queue where true; return 0; end if;
  quiet := case when s.vaie_quiet_from = s.vaie_quiet_to then false
                when s.vaie_quiet_from > s.vaie_quiet_to then hr >= s.vaie_quiet_from or hr < s.vaie_quiet_to
                else hr >= s.vaie_quiet_from and hr < s.vaie_quiet_to end;
  if quiet then return 0; end if;
  for q in
    select distinct on (x.user_id) x.* from public.vaie_notify_queue x
    order by x.user_id, case x.kind when 'price_drop' then 0 when 'back' then 1 else 2 end, x.created_at
  loop
    if exists (select 1 from public.notification_preferences p where p.user_id = q.user_id and not p.smart_enabled) then
      delete from public.vaie_notify_queue where user_id = q.user_id;
      continue;
    end if;
    if q.kind = 'new_match' and exists (select 1 from public.vaie_optouts o where o.user_id = q.user_id) then
      delete from public.vaie_notify_queue where id = q.id;
      continue;
    end if;
    if exists (select 1 from public.vaie_notify_log l where l.user_id = q.user_id and l.item_id = q.item_id and l.kind = q.kind
               and l.sent_at > now() - interval '14 days') then
      delete from public.vaie_notify_queue where id = q.id;
      continue;
    end if;
    select count(*) filter (where sent_at > now() - interval '1 day'), count(*) into d, w
      from public.vaie_notify_log where user_id = q.user_id and sent_at > now() - interval '7 days';
    if d >= s.vaie_notify_daily or w >= s.vaie_notify_weekly then continue; end if; -- waits (up to 3 days)
    perform public.notify_user(q.user_id, 'smart', q.title, q.message, q.item_id, q.url);
    insert into public.vaie_notify_log (user_id, kind, item_id) values (q.user_id, q.kind, q.item_id);
    delete from public.vaie_notify_queue where id = q.id;
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke execute on function public.vaie_send_notifications() from public, anon, authenticated;
grant execute on function public.vaie_send_notifications() to service_role;

-- 3) A/B tests of the ranking weights. Each device is always in the same group (from its id and the test's salt,
-- computed the same way in the browser: src/lib/vaie-ab.ts). Group A keeps the current weights, B gets the test's.
create or replace function public.vaie_ab_variant(_device text, _salt text)
returns text language sql immutable set search_path = public as $$
  select case when (select coalesce(sum(ascii(c)), 0) from regexp_split_to_table(coalesce(_salt, '') || coalesce(_device, ''), '') c) % 2 = 0
              then 'A' else 'B' end
$$;

-- Admin: start a test (_name + B's weights) or stop it (_name null).
create or replace function public.vaie_ab_set(_name text, _b jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text; v jsonb; ab jsonb;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'للإدارة بس' using errcode = '42501'; end if;
  if _name is null or trim(_name) = '' then
    update public.app_settings set vaie_ab = '{}'::jsonb where true;
    return '{}'::jsonb;
  end if;
  if char_length(trim(_name)) > 60 or _b is null or jsonb_typeof(_b) <> 'object' or _b = '{}'::jsonb then
    raise exception 'اسم التجربة وأوزان المجموعة B مطلوبين' using errcode = '22023';
  end if;
  for k, v in select * from jsonb_each(_b) loop
    if k not in ('interest','price','area','type','behavior','quality','fresh') or jsonb_typeof(v) <> 'number'
       or (v #>> '{}')::numeric not between 0 and 100 then
      raise exception 'وزن مش مقبول: %', k using errcode = '22023';
    end if;
  end loop;
  ab := jsonb_build_object('name', trim(_name), 'salt', substr(md5(random()::text || clock_timestamp()::text), 1, 8),
                           'b', _b, 'started', now());
  update public.app_settings set vaie_ab = ab where true;
  return ab;
end $$;
revoke execute on function public.vaie_ab_set(text, jsonb) from public, anon;
grant execute on function public.vaie_ab_set(text, jsonb) to authenticated;

-- Admin / staff: the running test, per group: visitors, unit opens, saves, contacts and leads since it started.
create or replace function public.vaie_ab_report()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ab jsonb; salt text; since timestamptz; r jsonb;
begin
  if not (public.has_role(auth.uid(), 'admin') or public.is_staff()) then raise exception 'للإدارة بس' using errcode = '42501'; end if;
  select vaie_ab into ab from public.app_settings limit 1;
  if ab is null or ab ->> 'name' is null then return jsonb_build_object('running', false); end if;
  salt := ab ->> 'salt';
  since := greatest((ab ->> 'started')::timestamptz, now() - interval '90 days');
  with d as (
    select public.vaie_ab_variant(device, salt) g, count(*) filter (where event = 'view') views,
           count(*) filter (where event = 'save') saves, count(*) filter (where event = 'contact') contacts
    from public.user_events where created_at >= since group by device),
  l as (select public.vaie_ab_variant(device, salt) g, count(*) n from public.leads
        where device is not null and created_at >= since group by 1),
  t as (select g, count(*) devices, sum(views) views, sum(saves) saves, sum(contacts) contacts from d group by g)
  select jsonb_object_agg(x.g, jsonb_build_object('devices', coalesce(t.devices, 0), 'views', coalesce(t.views, 0),
           'saves', coalesce(t.saves, 0), 'contacts', coalesce(t.contacts, 0), 'leads', coalesce(l.n, 0)))
    into r
  from (values ('A'), ('B')) x(g) left join t on t.g = x.g left join l on l.g = x.g;
  return jsonb_build_object('running', true, 'name', ab ->> 'name', 'started', ab ->> 'started', 'b', ab -> 'b', 'groups', r);
end $$;
revoke execute on function public.vaie_ab_report() from public, anon;
grant execute on function public.vaie_ab_report() to authenticated;

-- The cached public settings now also carry the running test (salt + B's weights only).
create or replace function public.vaie_public()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'on', coalesce(s.vaie_ranking, false) and coalesce(s.vaie_profiles, false),
    'weights', coalesce(s.vaie_weights, '{}'::jsonb),
    'popular', case when coalesce(s.vaie_ranking, false)
      then coalesce((select jsonb_object_agg(p.item_id, p.score) from public.vaie_popular p), '{}'::jsonb) else '{}'::jsonb end,
    'ab', case when coalesce(s.vaie_ranking, false) and s.vaie_ab ->> 'salt' is not null
      then jsonb_build_object('salt', s.vaie_ab ->> 'salt', 'b', coalesce(s.vaie_ab -> 'b', '{}'::jsonb)) end)
  from (select 1) x left join public.app_settings s on true
  limit 1
$$;
revoke execute on function public.vaie_public() from public;
grant execute on function public.vaie_public() to anon, authenticated;

-- 4) vaie_run: + the nightly rebuild (2–6 AM Cairo, once a day), new-unit matches and sending.
create or replace function public.vaie_run()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; built int := 0; gone int := 0; pop int := 0; intent int := 0; also int := -1; queued int := 0; sent int := 0;
        run_id bigint; res jsonb; hr int := extract(hour from now() at time zone 'Africa/Cairo');
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  select vaie_profiles, vaie_retention_days, vaie_ranking, vaie_intent, vaie_also, vaie_notify into s from public.app_settings limit 1;
  insert into public.job_runs (job) values ('vaie_run') returning id into run_id;
  begin
    if coalesce(s.vaie_profiles, false) then built := public.vaie_refresh_profiles(500); end if;
    if coalesce(s.vaie_ranking, false) then pop := public.vaie_refresh_popular(); end if;
    if coalesce(s.vaie_intent, false) then intent := public.vaie_refresh_intent(300); end if;
    if coalesce(s.vaie_also, false) and hr between 2 and 5
       and coalesce((select at from public.vaie_state where key = 'also'), '-infinity') < now() - interval '20 hours' then
      also := public.vaie_refresh_also();
    end if;
    if coalesce(s.vaie_notify, false) and coalesce(s.vaie_profiles, false) then queued := public.vaie_queue_matches(2000); end if;
    sent := public.vaie_send_notifications();
    delete from public.user_events where id in (
      select id from public.user_events where created_at < now() - make_interval(days => coalesce(s.vaie_retention_days, 90)) limit 20000);
    get diagnostics gone = row_count;
    delete from public.user_interest_profiles where updated_at < now() - interval '180 days' and coalesce(last_event_at, updated_at) < now() - interval '180 days';
    delete from public.vaie_daily where day < (now() at time zone 'Africa/Cairo')::date - 400;
    res := jsonb_build_object('profiles', built, 'popular', pop, 'intent', intent, 'also', also, 'queued', queued, 'sent', sent, 'deleted_events', gone);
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

-- First «also viewed» list now, instead of waiting for tonight.
select public.vaie_refresh_also();

commit;
