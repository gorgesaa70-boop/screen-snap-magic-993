-- Release 74 (apply after release 73): social auto-post — new listings go out at once; malls / compounds / projects: an announcement, then one unit a day; the brand-glass card.
begin;

-- Social auto-post v2 (release 74).
-- * A newly approved listing goes out right away (no posting times): the row is «instant» and the dispatcher asks
--   Buffer to share it now. The listings already waiting from «انشر العقارات الموجودة» keep the daily times.
-- * Anything with many units (a mall, a compound, a developer project): when a new one goes live on the site, one
--   announcement post goes out right away («متوفر الآن على فاليو عقار»). Then, once a day, at the hour it went live,
--   one of its available units goes out with its details, newest first, until every unit was posted once.
--   Mall units are therefore no longer posted on their own when approved.
-- * app_settings.social_groups: which of mall / compound / project take part (admin tab).
-- Additive only; re-runnable. After release 73.

alter table public.social_posts alter column property_id drop not null;
alter table public.social_posts add column if not exists kind text not null default 'property';
alter table public.social_posts add column if not exists group_type text;
alter table public.social_posts add column if not exists group_id uuid;
alter table public.social_posts add column if not exists unit_id uuid;
alter table public.social_posts add column if not exists instant boolean not null default false;
alter table public.social_posts add column if not exists label text;
do $$
begin
  alter table public.social_posts add constraint social_posts_kind_check check (
    (kind = 'property' and property_id is not null)
    or (kind = 'group' and group_type in ('mall','compound','project') and group_id is not null)
    or (kind = 'unit' and group_type in ('mall','compound','project') and group_id is not null and (property_id is not null or unit_id is not null)));
exception when duplicate_object then null;
end $$;
create unique index if not exists social_posts_group_uq on public.social_posts (group_type, group_id) where kind = 'group';
create unique index if not exists social_posts_unit_uq on public.social_posts (group_type, unit_id) where kind = 'unit' and unit_id is not null;
create index if not exists social_posts_group_idx on public.social_posts (group_type, group_id, created_at) where group_id is not null;

alter table public.app_settings add column if not exists social_groups text[] not null default array['mall','compound','project'];
-- Only malls / compounds / projects added after this release get an announcement (the old ones get daily units only).
alter table public.app_settings add column if not exists social_groups_since timestamptz not null default now();

-- A listing that becomes approved goes out right away. Mall units wait for their mall's daily turn instead.
create or replace function public.social_enqueue()
returns trigger language plpgsql security definer set search_path = public as $$
declare s record;
begin
  if new.review_status is distinct from 'approved' then return new; end if;
  if tg_op = 'UPDATE' and old.review_status = 'approved' then return new; end if;
  if coalesce(new.is_demo, false) then return new; end if;
  if coalesce(new.category, 'residential') = 'mall' then return new; end if;
  select social_autopost, social_since, social_categories into s from public.app_settings where id = 1;
  if not coalesce(s.social_autopost, false) or s.social_since is null then return new; end if;
  if new.created_at < s.social_since then return new; end if;
  if not (coalesce(new.category, 'residential') = any (s.social_categories)) then return new; end if;
  if coalesce(new.availability, 'available') <> 'available' then return new; end if;
  insert into public.social_posts (property_id, kind, instant, next_attempt_at)
  values (new.id, 'property', true, now())
  on conflict (property_id) do nothing;
  return new;
exception when others then
  perform public.log_app_error('server', left('social_enqueue: ' || sqlerrm, 500), '', 'trigger social_enqueue', '');
  return new;
end $$;
revoke execute on function public.social_enqueue() from public, anon, authenticated;

-- One announcement per mall / compound / project, right away, when it goes live (switch on, type chosen, new).
create or replace function public.social_enqueue_group(_type text, _id uuid, _name text, _created timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select social_autopost, social_groups, social_groups_since into s from public.app_settings where id = 1;
  if not coalesce(s.social_autopost, false) or not (_type = any (s.social_groups)) then return; end if;
  if _created < s.social_groups_since then return; end if;
  insert into public.social_posts (kind, group_type, group_id, instant, next_attempt_at, label)
  values ('group', _type, _id, true, now(), _name)
  on conflict do nothing;
exception when others then
  perform public.log_app_error('server', left('social_enqueue_group: ' || sqlerrm, 500), '', 'social_enqueue_group', '');
end $$;
revoke execute on function public.social_enqueue_group(text, uuid, text, timestamptz) from public, anon, authenticated;

create or replace function public.social_group_live()
returns trigger language plpgsql security definer set search_path = public as $$
declare live_now boolean; live_before boolean := false;
begin
  if tg_table_name = 'malls' then
    live_now := new.is_active;
    if tg_op = 'UPDATE' then live_before := old.is_active; end if;
    if live_now and not live_before then perform public.social_enqueue_group('mall', new.id, new.name, new.created_at); end if;
  elsif tg_table_name = 'compounds' then
    live_now := new.is_active and new.review_status = 'approved';
    if tg_op = 'UPDATE' then live_before := old.is_active and old.review_status = 'approved'; end if;
    if live_now and not live_before then perform public.social_enqueue_group('compound', new.id, new.name, new.created_at); end if;
  elsif tg_table_name = 'projects' then
    live_now := new.review_status = 'approved';
    if tg_op = 'UPDATE' then live_before := old.review_status = 'approved'; end if;
    if live_now and not live_before then perform public.social_enqueue_group('project', new.id, new.name, new.created_at); end if;
  end if;
  return new;
end $$;
revoke execute on function public.social_group_live() from public, anon, authenticated;
drop trigger if exists social_group_live on public.malls;
create trigger social_group_live after insert or update of is_active on public.malls
  for each row execute function public.social_group_live();
drop trigger if exists social_group_live on public.compounds;
create trigger social_group_live after insert or update of is_active, review_status on public.compounds
  for each row execute function public.social_group_live();
drop trigger if exists social_group_live on public.projects;
create trigger social_group_live after insert or update of review_status on public.projects
  for each row execute function public.social_group_live();

-- Once a day per mall / compound / project, at its own hour, queue its next available unit that was never posted,
-- newest first. The hour: when its announcement went out (a time between midnight and 9 AM becomes 9 PM); the ones
-- that were on the site before this release have no announcement, so they are spread over 10 AM – 10 PM by the date
-- they were added. Nothing when any post of that group went out in the last 20 hours. Returns how many were queued.
create or replace function public.social_daily_units()
returns integer language plpgsql security definer set search_path = public as $$
declare s record; g record; h integer; now_h integer; uid uuid; lbl text; n integer := 0;
begin
  select social_autopost, social_groups into s from public.app_settings where id = 1;
  if not coalesce(s.social_autopost, false) or coalesce(cardinality(s.social_groups), 0) = 0 then return 0; end if;
  now_h := extract(hour from now() at time zone 'Africa/Cairo')::integer;
  for g in
    with gs as (
      select 'mall'::text as t, m.id, m.name, m.created_at from public.malls m where m.is_active and 'mall' = any (s.social_groups)
      union all
      select 'compound', c.id, c.name, c.created_at from public.compounds c
        where c.is_active and c.review_status = 'approved' and 'compound' = any (s.social_groups)
      union all
      select 'project', p.id, p.name, p.created_at from public.projects p
        where p.review_status = 'approved' and 'project' = any (s.social_groups)
    ), a as (
      select gs.*, (select min(sp.created_at) from public.social_posts sp
                    where sp.kind = 'group' and sp.group_type = gs.t and sp.group_id = gs.id) as t0
      from gs
    )
    select a.*, row_number() over (partition by a.t0 is null order by a.created_at, a.id) as rk from a
  loop
    if g.t0 is not null then
      h := extract(hour from g.t0 at time zone 'Africa/Cairo')::integer;
      if h < 9 then h := 21; end if;
    else
      h := 10 + ((g.rk - 1) % 13)::integer;
    end if;
    if h <> now_h then continue; end if;
    if exists (select 1 from public.social_posts sp where sp.group_type = g.t and sp.group_id = g.id
               and sp.created_at > now() - interval '20 hours') then continue; end if;
    uid := null;
    if g.t = 'mall' then
      select pr.id, pr.title into uid, lbl from public.properties pr
      where pr.category = 'mall' and pr.mall_id = g.id and pr.review_status = 'approved' and not coalesce(pr.is_demo, false)
        and coalesce(pr.availability, 'available') = 'available'
        and not exists (select 1 from public.social_posts sp where sp.property_id = pr.id)
      order by pr.created_at desc limit 1;
      if uid is not null then
        insert into public.social_posts (kind, group_type, group_id, property_id, instant, next_attempt_at, label)
        values ('unit', 'mall', g.id, uid, true, now(), g.name || ' · ' || lbl) on conflict do nothing;
        n := n + 1;
      end if;
    elsif g.t = 'compound' then
      select u.id, u.unit_type || ' ' || coalesce('VC-' || u.unit_no, '') into uid, lbl from public.compound_units u
      where u.compound_id = g.id and u.status = 'available'
        and not exists (select 1 from public.social_posts sp where sp.kind = 'unit' and sp.group_type = 'compound' and sp.unit_id = u.id)
      order by u.created_at desc limit 1;
      if uid is not null then
        insert into public.social_posts (kind, group_type, group_id, unit_id, instant, next_attempt_at, label)
        values ('unit', 'compound', g.id, uid, true, now(), g.name || ' · ' || lbl) on conflict do nothing;
        n := n + 1;
      end if;
    else
      select u.id, u.unit_type || ' ' || coalesce('VP-' || u.unit_no, '') into uid, lbl from public.project_units u
      where u.project_id = g.id and u.status = 'available'
        and not exists (select 1 from public.social_posts sp where sp.kind = 'unit' and sp.group_type = 'project' and sp.unit_id = u.id)
      order by u.created_at desc limit 1;
      if uid is not null then
        insert into public.social_posts (kind, group_type, group_id, unit_id, instant, next_attempt_at, label)
        values ('unit', 'project', g.id, uid, true, now(), g.name || ' · ' || lbl) on conflict do nothing;
        n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.social_daily_units() from public, anon, authenticated;
grant execute on function public.social_daily_units() to service_role;

-- Claiming: instant posts first (newest first, no time booked: Buffer shares them now); then the backlog on the daily
-- times exactly as before.
create or replace function public.social_claim(_n integer default 3)
returns setof public.social_posts language plpgsql security definer set search_path = public as $$
declare free timestamptz[]; ids uuid[]; i integer; lim integer := greatest(1, least(_n, 10));
begin
  return query
  update public.social_posts p set status = 'processing', attempts = p.attempts + 1, updated_at = now()
  where p.id in (
    select id from public.social_posts
    where status in ('pending','partial') and instant and next_attempt_at <= now()
    order by created_at desc limit lim
    for update skip locked)
  returning p.*;

  return query
  update public.social_posts p set status = 'processing', attempts = p.attempts + 1, updated_at = now()
  where p.id in (
    select id from public.social_posts
    where status in ('pending','partial') and not instant and next_attempt_at <= now() and scheduled_for > now() + interval '2 minutes'
    order by scheduled_for limit lim
    for update skip locked)
  returning p.*;

  free := array(select public.social_free_slots());
  if coalesce(array_length(free, 1), 0) = 0 then return; end if;
  ids := array(
    select id from public.social_posts
    where status in ('pending','partial') and not instant and next_attempt_at <= now()
      and (scheduled_for is null or scheduled_for <= now() + interval '2 minutes')
    order by created_at desc limit least(lim, array_length(free, 1))
    for update skip locked);
  for i in 1 .. coalesce(array_length(ids, 1), 0) loop
    return query
    update public.social_posts p set status = 'processing', attempts = p.attempts + 1, scheduled_for = free[i], updated_at = now()
    where p.id = ids[i]
    returning p.*;
  end loop;
end $$;
revoke execute on function public.social_claim(integer) from public, anon, authenticated;
grant execute on function public.social_claim(integer) to service_role;

-- The database queues the daily units, then calls the site only when something is due.
create or replace function public.call_social_dispatch()
returns void language plpgsql security definer set search_path = public as $$
declare site text; sec text;
begin
  begin
    perform public.social_daily_units();
  exception when others then
    perform public.log_app_error('server', left('social_daily_units: ' || sqlerrm, 500), '', 'pg_cron call_social_dispatch', '');
  end;
  update public.social_posts set status = 'pending', updated_at = now()
  where status = 'processing' and updated_at < now() - interval '15 minutes';
  if not exists (
    select 1 from public.social_posts
    where status in ('pending','partial') and next_attempt_at <= now()
      and (instant or scheduled_for > now() + interval '2 minutes' or exists (select 1 from public.social_free_slots()))
  ) then return; end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null or to_regclass('public.push_config') is null then return; end if;
  execute 'select site_url, secret from public.push_config where id = 1' into site, sec;
  if sec is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, params := ''{}''::jsonb, headers := $3, timeout_milliseconds := 60000)'
    using site || '/api/public/social/dispatch', '{}'::jsonb,
          jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', sec);
exception when others then
  perform public.log_app_error('server', left('call_social_dispatch: ' || sqlerrm, 500), '', 'pg_cron call_social_dispatch', '');
end $$;
revoke execute on function public.call_social_dispatch() from public, anon, authenticated;
grant execute on function public.call_social_dispatch() to service_role;

-- Admin notifications name the mall / compound / unit too (no listing behind them).
create or replace function public.social_finish(_id uuid, _status text, _results jsonb, _error text,
  _card_url text default null, _caption text default null, _retry_minutes integer default 60)
returns void language plpgsql security definer set search_path = public as $$
declare p record; what text;
begin
  if _status not in ('posted','partial','failed','pending','skipped') then raise exception 'bad status'; end if;
  update public.social_posts set
    status = _status, results = coalesce(_results, results), error = nullif(_error, ''),
    card_url = coalesce(_card_url, card_url), caption = coalesce(_caption, caption),
    posted_at = case when _status = 'posted' then now() else posted_at end,
    next_attempt_at = now() + make_interval(mins => greatest(1, _retry_minutes)), updated_at = now()
  where id = _id;
  if _status not in ('posted','failed') then return; end if;
  select sp.label, sp.group_id, pr.id as pid, pr.title, pr.listing_no into p
  from public.social_posts sp left join public.properties pr on pr.id = sp.property_id where sp.id = _id;
  what := trim(coalesce('VA-' || p.listing_no || ' ', '') || coalesce(p.label, p.title, ''));
  if _status = 'posted' then
    perform public.notify_admins('admin', 'اتنشر على السوشيال', what, coalesce(p.pid, p.group_id), '/admin?tab=social');
  else
    perform public.notify_admins('admin', 'فشل النشر على السوشيال', what || ' — ' || left(coalesce(_error, ''), 200), coalesce(p.pid, p.group_id), '/admin?tab=social');
  end if;
end $$;
revoke execute on function public.social_finish(uuid, text, jsonb, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.social_finish(uuid, text, jsonb, text, text, text, integer) to service_role;

commit;
