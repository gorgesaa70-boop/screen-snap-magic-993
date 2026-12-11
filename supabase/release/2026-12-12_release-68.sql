-- Release 68 (apply after release 67): VAIE phase 5 — the intelligence control center.
begin;

-- VAIE phase 5 (release 68): the intelligence control center. Switches and limits, ranking weights as saved versions
-- with one-click restore, indicators, «ليه ظهر؟» and data quality, behind a new staff section «محرك الذكاء» (key ai).
-- Also: unit opens from a suggestion strip keep their source (for_you, continue, popular, similar, also).

-- 1) track_events: same as release 64, plus the strip a unit was opened from.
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
      elsif ev = 'view' and val ->> 'src' in ('for_you','continue','popular','similar','also') then
        -- A unit opened from a suggestion strip: keep which one (the control center counts them).
        val := jsonb_build_object('src', val ->> 'src');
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

-- 2) Weights as saved versions (every change keeps the one before, one click brings it back).
create table if not exists public.vaie_weight_versions (
  id bigint generated always as identity primary key,
  weights jsonb not null check (jsonb_typeof(weights) = 'object'),
  note text check (note is null or char_length(note) <= 200),
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.vaie_weight_versions enable row level security;
grant all on public.vaie_weight_versions to service_role;

-- The weights in use when this release is applied become version #1.
insert into public.vaie_weight_versions (weights, note)
select coalesce((select vaie_weights from public.app_settings limit 1), '{}'::jsonb), 'الأوزان وقت تشغيل لوحة التحكم'
where not exists (select 1 from public.vaie_weight_versions);

create or replace function public.vaie_check_weights(_w jsonb)
returns void language plpgsql immutable set search_path = public as $$
declare k text; v jsonb;
begin
  if _w is null or jsonb_typeof(_w) <> 'object' then raise exception 'الأوزان مش مظبوطة' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(_w) loop
    if k not in ('interest','price','area','type','behavior','quality','fresh') or jsonb_typeof(v) <> 'number'
       or (v #>> '{}')::numeric not between 0 and 100 then
      raise exception 'وزن مش مقبول: %', k using errcode = '22023';
    end if;
  end loop;
end $$;

-- 3) Control center (admin, or staff holding the «محرك الذكاء» section): settings + versions.
create or replace function public.vaie_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s public.app_settings;
begin
  if not public.staff_can('ai', 'view') then raise exception 'محتاج صلاحية «محرك الذكاء»' using errcode = '42501'; end if;
  select * into s from public.app_settings limit 1;
  return jsonb_build_object(
    'can_edit', public.staff_can('ai', 'edit'),
    'settings', jsonb_build_object(
      'vaie_tracking', s.vaie_tracking, 'vaie_profiles', s.vaie_profiles, 'vaie_ranking', s.vaie_ranking,
      'vaie_intent', s.vaie_intent, 'vaie_also', s.vaie_also, 'vaie_notify', s.vaie_notify,
      'vaie_retention_days', s.vaie_retention_days, 'vaie_notify_daily', s.vaie_notify_daily, 'vaie_notify_weekly', s.vaie_notify_weekly,
      'vaie_quiet_from', s.vaie_quiet_from, 'vaie_quiet_to', s.vaie_quiet_to),
    'weights', coalesce(s.vaie_weights, '{}'::jsonb),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'weights', v.weights, 'note', v.note, 'created_at', v.created_at) order by v.id desc)
      from (select * from public.vaie_weight_versions order by id desc limit 20) v), '[]'::jsonb));
end $$;
revoke execute on function public.vaie_admin() from public, anon;
grant execute on function public.vaie_admin() to authenticated;

-- Switches and limits: only the keys sent change; the table's own checks keep the ranges.
create or replace function public.vaie_admin_set(_patch jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not public.staff_can('ai', 'edit') then raise exception 'محتاج صلاحية تعديل «محرك الذكاء»' using errcode = '42501'; end if;
  if _patch is null or jsonb_typeof(_patch) <> 'object' then raise exception 'مفيش تعديل' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(_patch) loop
    if k not in ('vaie_tracking','vaie_profiles','vaie_ranking','vaie_intent','vaie_also','vaie_notify',
                 'vaie_retention_days','vaie_notify_daily','vaie_notify_weekly','vaie_quiet_from','vaie_quiet_to') then
      raise exception 'إعداد مش معروف: %', k using errcode = '22023';
    end if;
  end loop;
  update public.app_settings set
    vaie_tracking = coalesce((_patch ->> 'vaie_tracking')::boolean, vaie_tracking),
    vaie_profiles = coalesce((_patch ->> 'vaie_profiles')::boolean, vaie_profiles),
    vaie_ranking = coalesce((_patch ->> 'vaie_ranking')::boolean, vaie_ranking),
    vaie_intent = coalesce((_patch ->> 'vaie_intent')::boolean, vaie_intent),
    vaie_also = coalesce((_patch ->> 'vaie_also')::boolean, vaie_also),
    vaie_notify = coalesce((_patch ->> 'vaie_notify')::boolean, vaie_notify),
    vaie_retention_days = coalesce((_patch ->> 'vaie_retention_days')::int, vaie_retention_days),
    vaie_notify_daily = coalesce((_patch ->> 'vaie_notify_daily')::smallint, vaie_notify_daily),
    vaie_notify_weekly = coalesce((_patch ->> 'vaie_notify_weekly')::smallint, vaie_notify_weekly),
    vaie_quiet_from = coalesce((_patch ->> 'vaie_quiet_from')::smallint, vaie_quiet_from),
    vaie_quiet_to = coalesce((_patch ->> 'vaie_quiet_to')::smallint, vaie_quiet_to)
  where true;
  return public.vaie_admin();
end $$;
revoke execute on function public.vaie_admin_set(jsonb) from public, anon;
grant execute on function public.vaie_admin_set(jsonb) to authenticated;

-- Save new weights as a version (empty = the built-in defaults), or bring an older version back.
create or replace function public.vaie_weights_save(_weights jsonb, _note text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare vid bigint;
begin
  if not public.staff_can('ai', 'edit') then raise exception 'محتاج صلاحية تعديل «محرك الذكاء»' using errcode = '42501'; end if;
  perform public.vaie_check_weights(_weights);
  insert into public.vaie_weight_versions (weights, note, created_by)
  values (_weights, nullif(left(trim(coalesce(_note, '')), 200), ''), auth.uid()) returning id into vid;
  update public.app_settings set vaie_weights = _weights where true;
  return vid;
end $$;
revoke execute on function public.vaie_weights_save(jsonb, text) from public, anon;
grant execute on function public.vaie_weights_save(jsonb, text) to authenticated;

create or replace function public.vaie_weights_restore(_id bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare w jsonb;
begin
  if not public.staff_can('ai', 'edit') then raise exception 'محتاج صلاحية تعديل «محرك الذكاء»' using errcode = '42501'; end if;
  select weights into w from public.vaie_weight_versions where id = _id;
  if w is null then raise exception 'الإصدار ده مش موجود' using errcode = '22023'; end if;
  return public.vaie_weights_save(w, format('رجوع لإصدار #%s', _id));
end $$;
revoke execute on function public.vaie_weights_restore(bigint) from public, anon;
grant execute on function public.vaie_weights_restore(bigint) to authenticated;

-- 4) Indicators for a period (counts only, nobody's details).
create or replace function public.vaie_metrics(_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n int := least(greatest(coalesce(_days, 30), 1), 90); since timestamptz := now() - make_interval(days => least(greatest(coalesce(_days, 30), 1), 90));
        sday date := (now() at time zone 'Africa/Cairo')::date - least(greatest(coalesce(_days, 30), 1), 90) + 1;
begin
  if not public.staff_can('ai', 'view') then raise exception 'محتاج صلاحية «محرك الذكاء»' using errcode = '42501'; end if;
  return (with ev as (select device, event, item_id, value from public.user_events where created_at >= since),
    views as (select item_id, count(*) c from ev where event = 'view' and item_id is not null group by 1),
    st as (select case stage::text when 'new' then 0 when 'contacted' then 1 when 'qualified' then 2
               when 'visit_scheduled' then 3 when 'viewing' then 3 when 'visited' then 3 when 'negotiating' then 3
               when 'reserved' then 4 when 'contracted' then 5 when 'won' then 5 when 'sold' then 5 else 0 end rk, intent_score
           from public.leads where created_at >= since)
  select jsonb_build_object(
    'days', n,
    'visitors', (select count(distinct device) from ev),
    'views', (select count(*) from ev where event = 'view'),
    'rec_views', coalesce((select jsonb_object_agg(src, c) from (select value ->> 'src' src, count(*) c from ev
                  where event = 'view' and value ->> 'src' is not null group by 1) x), '{}'::jsonb),
    'saves', (select count(*) from ev where event = 'save'),
    'contacts', (select count(*) from ev where event = 'contact'),
    'searches', (select count(*) from public.app_searches where created_at >= since),
    'searches_found', (select count(*) from public.app_searches where created_at >= since and results > 0),
    'leads', (select count(*) from st),
    'qualified', (select count(*) from st where rk >= 2),
    'viewings', (select count(*) from st where rk >= 3),
    'hot_leads', (select count(*) from st where intent_score >= 75),
    'deals', (select count(*) from public.deals where review_status = 'approved' and sale_date >= sday),
    'smart_sent', (select count(*) from public.vaie_notify_log where sent_at >= since),
    'smart_off', (select count(*) from public.notification_preferences where not smart_enabled),
    'optouts', (select count(*) from public.vaie_optouts),
    'items_viewed', (select count(*) from views),
    'top10_share', (select case when sum(c) > 0 then round(100.0 * (select sum(c) from (select c from views order by c desc limit 10) t) / sum(c)) end from views),
    'quality', coalesce((select jsonb_agg(to_jsonb(v) order by v.day desc) from public.vaie_daily v where v.day >= sday), '[]'::jsonb),
    'errors', coalesce((select sum(count) from public.app_errors where day >= sday
                and message ~ '^(vaie|leads_vaie|properties_vaie|units_vaie)'), 0),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('at', started_at, 'ok', error is null, 'result', result, 'error', error) order by started_at desc)
              from (select * from public.job_runs where job = 'vaie_run' order by started_at desc limit 6) j), '[]'::jsonb),
    'last_also', (select at from public.vaie_state where key = 'also')));
end $$;
revoke execute on function public.vaie_metrics(integer) from public, anon;
grant execute on function public.vaie_metrics(integer) to authenticated;

-- 5) «ليه العقار ده ظهر للعميل ده؟»: the interest profile behind a lead (by its number) or a device id. The page then
-- scores the units with the same rules the visitor's browser uses and shows the reasons. Nothing for opted-out accounts.
create or replace function public.vaie_explain_profile(_ref text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r text := trim(coalesce(_ref, '')); l record; k text; p public.user_interest_profiles;
begin
  if not public.staff_can('ai', 'view') then raise exception 'محتاج صلاحية «محرك الذكاء»' using errcode = '42501'; end if;
  if r ~* '^(va-?)?\d{1,9}$' then
    select id, name, device, customer_id into l from public.leads where lead_no = regexp_replace(r, '\D', '', 'g')::bigint;
    if l.id is null then return jsonb_build_object('found', false, 'why', 'مفيش ليد بالرقم ده'); end if;
    if l.customer_id is not null and exists (select 1 from public.vaie_optouts o where o.user_id = l.customer_id) then
      return jsonb_build_object('found', false, 'why', 'العميل قافل «خصّص تجربتي»');
    end if;
    select * into p from public.user_interest_profiles
      where key in ('u:' || l.customer_id::text, 'd:' || l.device) order by (key like 'u:%') desc limit 1;
    if p.key is null then return jsonb_build_object('found', false, 'why', 'العميل ده مالوش نشاط على الموقع'); end if;
    return jsonb_build_object('found', true, 'label', format('%s (VA-%s)', l.name, lpad((select lead_no from public.leads where id = l.id)::text, 6, '0')),
      'profile', to_jsonb(p) - 'key' - 'user_id' - 'device');
  elsif r ~ '^[A-Za-z0-9_-]{8,64}$' then
    select * into p from public.user_interest_profiles where key = 'd:' || r;
    if p.key is null then return jsonb_build_object('found', false, 'why', 'الجهاز ده مالوش نشاط كفاية'); end if;
    return jsonb_build_object('found', true, 'label', 'جهاز ' || left(r, 6) || '…', 'profile', to_jsonb(p) - 'key' - 'user_id' - 'device');
  end if;
  return jsonb_build_object('found', false, 'why', 'اكتب رقم الليد (VA-000123) أو رقم الجهاز');
end $$;
revoke execute on function public.vaie_explain_profile(text) from public, anon;
grant execute on function public.vaie_explain_profile(text) to authenticated;

-- 6) Employees holding «محرك الذكاء» (edit) may change the engine's own settings (vaie_*), nothing else.
create or replace function public.app_settings_staff_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare k text; o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); sec text;
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.has_role(auth.uid(), 'admin') then return new; end if;
  for k in select jsonb_object_keys(n) loop
    if k in ('updated_at', 'updated_by') or (o -> k) is not distinct from (n -> k) then continue; end if;
    sec := case
      when k like 'announce%' then 'announce'
      when k like 'site_closed%' then 'closed'
      when k = 'floating_whatsapp' then 'wa'
      when k in ('ios_url', 'android_url') then 'app'
      when k like 'wa_bot%' then 'wa_inbox'
      when k in ('work_start_hour', 'work_end_hour') then 'routing'
      when k like 'featured_%price' or k like 'plan\_%' or k = 'subscription_grace_days' then 'plans'
      when k like 'vaie_%' then 'ai'
      else null end;
    if sec is null or not public.staff_can(sec, 'edit') then
      raise exception 'not allowed to change %', k using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;

commit;
