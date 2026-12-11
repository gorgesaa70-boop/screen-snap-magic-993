-- Release 65 (2026-12-12): VAIE phase 2 — personal ranking switch + weights + «الأكثر طلبًا» list.
-- Apply AFTER release 64, BEFORE Publish. One transaction.
begin;
-- VAIE phase 2: personal ranking settings + "most wanted" list (release 65).
-- Ranking itself runs in the visitor's browser on top of the cached feed; the database only keeps
-- the switch, the weights (admin-editable, defaults in src/lib/vaie-rank.ts) and a popularity list
-- rebuilt every 10 minutes by vaie_run(). Nothing personal is exposed: popularity is counts only.

alter table public.app_settings
  add column if not exists vaie_ranking boolean not null default true,
  add column if not exists vaie_weights jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'app_settings_vaie_weights') then
    alter table public.app_settings add constraint app_settings_vaie_weights check (jsonb_typeof(vaie_weights) = 'object');
  end if;
end $$;

-- Most viewed / contacted in the last 14 days (0..1, relative to the top item), 300 items at most.
create table if not exists public.vaie_popular (
  item_id uuid primary key,
  score real not null check (score > 0 and score <= 1),
  updated_at timestamptz not null default now()
);
alter table public.vaie_popular enable row level security;
grant all on public.vaie_popular to service_role;

create or replace function public.vaie_refresh_popular()
returns integer language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.vaie_popular where true;
  with s as (
    -- Listings: the existing per-device-per-day counters.
    select property_id id, sum(views) + 5 * sum(contacts) v
    from public.listing_stats_daily where day > (now() at time zone 'Africa/Cairo')::date - 14 group by 1
    union all
    -- Compound / project price-list units: distinct visitors from the engine's events.
    select item_id, count(distinct device) filter (where event = 'view') + 5 * count(distinct device) filter (where event = 'contact')
    from public.user_events
    where item_kind in ('compound_unit','project_unit') and item_id is not null and created_at > now() - interval '14 days' group by 1),
  t as (select id, sum(v) v from s group by 1 having sum(v) >= 3 order by 2 desc limit 300)
  insert into public.vaie_popular (item_id, score)
  select id, greatest(round((v / max(v) over ())::numeric, 3), 0.001) from t;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.vaie_refresh_popular() from public, anon, authenticated;
grant execute on function public.vaie_refresh_popular() to service_role;

-- One public call for the cached feed: is ranking on, the weights, and the popularity list.
create or replace function public.vaie_public()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'on', coalesce(s.vaie_ranking, false) and coalesce(s.vaie_profiles, false),
    'weights', coalesce(s.vaie_weights, '{}'::jsonb),
    'popular', case when coalesce(s.vaie_ranking, false)
      then coalesce((select jsonb_object_agg(p.item_id, p.score) from public.vaie_popular p), '{}'::jsonb) else '{}'::jsonb end)
  from (select 1) x left join public.app_settings s on true
  limit 1
$$;
revoke execute on function public.vaie_public() from public;
grant execute on function public.vaie_public() to anon, authenticated;

-- vaie_run now also rebuilds the popularity list (when ranking is on).
create or replace function public.vaie_run()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; built int := 0; gone int := 0; pop int := 0; run_id bigint; res jsonb;
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  select vaie_profiles, vaie_retention_days, vaie_ranking into s from public.app_settings limit 1;
  insert into public.job_runs (job) values ('vaie_run') returning id into run_id;
  begin
    if coalesce(s.vaie_profiles, false) then built := public.vaie_refresh_profiles(500); end if;
    if coalesce(s.vaie_ranking, false) then pop := public.vaie_refresh_popular(); end if;
    delete from public.user_events where id in (
      select id from public.user_events where created_at < now() - make_interval(days => coalesce(s.vaie_retention_days, 90)) limit 20000);
    get diagnostics gone = row_count;
    delete from public.user_interest_profiles where updated_at < now() - interval '180 days' and coalesce(last_event_at, updated_at) < now() - interval '180 days';
    delete from public.vaie_daily where day < (now() at time zone 'Africa/Cairo')::date - 400;
    res := jsonb_build_object('profiles', built, 'popular', pop, 'deleted_events', gone);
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
commit;
