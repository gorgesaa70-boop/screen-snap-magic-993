-- فاليو عقار — إصدار 60: المشاريع والكمبوندات ووحداتها والعقارات بتروح VALUNIVO وتظهر في شاشة «الربط» هناك.
-- * المنشور والمقبول بس، وبتاع الحسابات اللي «بيروح» (إصدار 59) + عقارات فاليو عقار نفسها.
-- * أول مرة بيتبعت كله على مراحل (150 كل دقيقة)، وبعدها أي تعديل أو مسح بيتبعت لوحده.
-- إضافة بس، ينفع يتشغل تاني. بعد إصدار 59. محتاج Publish للخانة الجديدة.
--   20261210100000_valunivo-catalog.sql

begin;
-- Release 60: Value Aqar's projects, compounds, their units and its listings go to VALUNIVO too, so they show in
-- VALUNIVO's «الربط» screen (rules per project / property; adopting a project brings its units into the inventory).
-- * Only what is published and approved, and only of the accounts the admin keeps «بيروح» (release 59) + Value Aqar's own.
-- * Every change is queued; the scheduler sends up to 150 a minute and only what really changed (a hash per item).
--   Hidden / deleted / switched-off items are removed from VALUNIVO.

alter table public.valunivo_sends drop constraint if exists valunivo_sends_kind_check;
alter table public.valunivo_sends add constraint valunivo_sends_kind_check check (kind in ('lead', 'wa', 'test', 'catalog'));

create table if not exists public.valunivo_queue (
  kind text not null check (kind in ('project', 'compound', 'project_unit', 'compound_unit', 'property')),
  ref_id uuid not null,
  queued_at timestamptz not null default now(),
  primary key (kind, ref_id)
);
alter table public.valunivo_queue enable row level security;
revoke all on public.valunivo_queue from public, anon, authenticated;
grant all on public.valunivo_queue to service_role;

-- What VALUNIVO has now (so only real changes are sent, and removals know what to remove).
create table if not exists public.valunivo_catalog (
  kind text not null,
  ref_id uuid not null,
  parent_id uuid,
  hash text not null,
  sent_at timestamptz not null default now(),
  primary key (kind, ref_id)
);
alter table public.valunivo_catalog enable row level security;
revoke all on public.valunivo_catalog from public, anon, authenticated;
grant all on public.valunivo_catalog to service_role;

-- An account's items go while it is «بيروح», active and not deleted (no account = Value Aqar's own).
create or replace function public.valunivo_account_on(_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _id is null or coalesce((select b.valunivo_sync and b.is_active and b.deleted_at is null from public.brokers b where b.id = _id), false)
$$;
revoke execute on function public.valunivo_account_on(uuid) from public, anon, authenticated;

-- The record VALUNIVO gets for an item, or null when it must not be there.
create or replace function public.valunivo_item(_kind text, _id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if _kind = 'project' then
    select jsonb_build_object('id', p.id, 'name', p.name, 'developer', b.name, 'city', p.city, 'area', p.area,
        'location', concat_ws('، ', nullif(p.area, ''), nullif(p.city, '')), 'delivery_date', p.delivery_date,
        'url', 'https://valueaqar.com/projects/' || p.id)
      into r from public.projects p left join public.brokers b on b.id = p.developer_id
      where p.id = _id and p.review_status = 'approved' and public.valunivo_account_on(p.developer_id);
  elsif _kind = 'compound' then
    select jsonb_build_object('id', c.id, 'name', c.name, 'developer', coalesce(b.name, c.developer_name), 'city', c.city, 'area', c.area,
        'location', coalesce(nullif(c.location, ''), concat_ws('، ', nullif(c.area, ''), nullif(c.city, ''))), 'delivery_year', c.delivery_year,
        'url', 'https://valueaqar.com/compounds/' || c.id)
      into r from public.compounds c left join public.brokers b on b.id = c.developer_id
      where c.id = _id and c.is_active and c.review_status = 'approved' and public.valunivo_account_on(c.developer_id);
  elsif _kind = 'project_unit' then
    select jsonb_build_object('id', u.id, 'project_id', u.project_id, 'unit_no', coalesce(nullif(u.code, ''), u.unit_no::text),
        'unit_type', u.unit_type, 'floor', u.floor, 'area_m2', u.size, 'price', u.price, 'rooms', u.rooms, 'baths', u.baths,
        'status', case u.status when 'unavailable' then 'inactive' else u.status end, 'notes', u.notes)
      into r from public.project_units u
      where u.id = _id and public.valunivo_item('project', u.project_id) is not null;
  elsif _kind = 'compound_unit' then
    select jsonb_build_object('id', u.id, 'compound_id', u.compound_id, 'unit_no', coalesce(nullif(u.unit_label, ''), nullif(u.code, ''), u.unit_no::text),
        'unit_type', u.unit_type, 'floor', u.floor, 'building', u.building, 'finishing', u.finishing, 'area_m2', u.size, 'price', u.price,
        'rooms', u.rooms, 'baths', u.baths, 'status', case u.status when 'unavailable' then 'inactive' else u.status end, 'notes', u.notes)
      into r from public.compound_units u
      where u.id = _id and public.valunivo_item('compound', u.compound_id) is not null;
  elsif _kind = 'property' then
    select jsonb_build_object('id', p.id, 'title', p.title, 'type', p.type, 'category', p.category, 'purpose', p.status,
        'city', p.city, 'area', p.area, 'location', concat_ws('، ', nullif(p.area, ''), nullif(p.city, '')),
        'price', p.price, 'area_m2', p.size, 'rooms', p.rooms, 'baths', p.baths, 'floor', p.floor, 'finishing', p.finishing,
        'status', p.availability, 'listing_no', p.listing_no, 'broker', b.name, 'project_id', p.compound_id,
        'url', 'https://valueaqar.com/properties/' || p.id)
      into r from public.properties p left join public.brokers b on b.id = p.broker_id
      where p.id = _id and p.review_status = 'approved' and not p.hidden_by_plan and not p.is_demo and p.stale_hidden_at is null
        and (p.listed_until is null or p.listed_until > now()) and public.valunivo_account_on(p.broker_id);
  end if;
  return jsonb_strip_nulls(r);
end $$;
revoke execute on function public.valunivo_item(text, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ queueing every change
create or replace function public.valunivo_enqueue()
returns trigger language plpgsql security definer set search_path = public as $$
declare k text := tg_argv[0]; rid uuid := coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id'))::uuid;
begin
  insert into public.valunivo_queue (kind, ref_id) values (k, rid) on conflict do nothing;
  -- a project / compound that changes can hide or show all its units
  if tg_op = 'UPDATE' and k = 'project' then
    insert into public.valunivo_queue (kind, ref_id) select 'project_unit', u.id from public.project_units u where u.project_id = rid on conflict do nothing;
  elsif tg_op = 'UPDATE' and k = 'compound' then
    insert into public.valunivo_queue (kind, ref_id) select 'compound_unit', u.id from public.compound_units u where u.compound_id = rid on conflict do nothing;
  end if;
  return null;
exception when others then
  perform public.log_app_error('server', left('valunivo_enqueue: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.valunivo_enqueue() from public, anon, authenticated;

drop trigger if exists valunivo_enqueue on public.projects;
create trigger valunivo_enqueue after insert or update or delete on public.projects for each row execute function public.valunivo_enqueue('project');
drop trigger if exists valunivo_enqueue on public.compounds;
create trigger valunivo_enqueue after insert or update or delete on public.compounds for each row execute function public.valunivo_enqueue('compound');
drop trigger if exists valunivo_enqueue on public.project_units;
create trigger valunivo_enqueue after insert or update or delete on public.project_units for each row execute function public.valunivo_enqueue('project_unit');
drop trigger if exists valunivo_enqueue on public.compound_units;
create trigger valunivo_enqueue after insert or update or delete on public.compound_units for each row execute function public.valunivo_enqueue('compound_unit');
drop trigger if exists valunivo_enqueue on public.properties;
create trigger valunivo_enqueue after insert or update or delete on public.properties for each row execute function public.valunivo_enqueue('property');

-- Everything of one account (or all, _id null) back in the queue.
create or replace function public.valunivo_catalog_fill(_account uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.valunivo_queue (kind, ref_id)
    select 'property', id from public.properties where _account is null or broker_id = _account
    union all select 'project', id from public.projects where _account is null or developer_id = _account
    union all select 'project_unit', u.id from public.project_units u join public.projects p on p.id = u.project_id where _account is null or p.developer_id = _account
    union all select 'compound', id from public.compounds where _account is null or developer_id = _account
    union all select 'compound_unit', u.id from public.compound_units u join public.compounds c on c.id = u.compound_id where _account is null or c.developer_id = _account
    union all select kind, ref_id from public.valunivo_catalog where _account is null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.valunivo_catalog_fill(uuid) from public, anon, authenticated;

-- An account switched on/off (release 59), suspended, deleted or renamed → all its items again.
create or replace function public.valunivo_broker_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.valunivo_catalog_fill(new.id);
  return null;
exception when others then
  perform public.log_app_error('server', left('valunivo_broker_changed: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.valunivo_broker_changed() from public, anon, authenticated;
drop trigger if exists valunivo_broker_changed on public.brokers;
create trigger valunivo_broker_changed after update on public.brokers for each row
  when (old.valunivo_sync is distinct from new.valunivo_sync or old.is_active is distinct from new.is_active
    or old.deleted_at is distinct from new.deleted_at or old.name is distinct from new.name)
  execute function public.valunivo_broker_changed();

-- ------------------------------------------------------------------ sending (every minute)
create or replace function public.valunivo_catalog_run(_limit int default 150)
returns int language plpgsql security definer set search_path = public as $$
declare q record; rec jsonb; c public.valunivo_catalog; h text; sid bigint; n int := 0;
  tbl text; par uuid;
begin
  if not exists (select 1 from public.valunivo_config where id = 1 and active and key is not null) then return 0; end if;
  for q in select * from public.valunivo_queue
      order by (kind in ('project', 'compound')) desc, queued_at limit _limit for update skip locked loop
    tbl := case q.kind when 'project' then 'projects' when 'compound' then 'compounds' when 'project_unit' then 'project_units'
      when 'compound_unit' then 'compound_units' else 'properties' end;
    rec := public.valunivo_item(q.kind, q.ref_id);
    select * into c from public.valunivo_catalog where kind = q.kind and ref_id = q.ref_id;
    sid := null;
    if rec is null then
      if c.ref_id is not null then
        sid := public.valunivo_post('catalog', q.ref_id, tbl, jsonb_build_object('type', 'DELETE', 'table', tbl, 'schema', 'public',
          'record', jsonb_strip_nulls(jsonb_build_object('id', q.ref_id,
            case when q.kind = 'compound_unit' then 'compound_id' else 'project_id' end, c.parent_id))));
        if sid is null then exit; end if;                                       -- link off / pg_net missing: keep the queue
        delete from public.valunivo_catalog where kind = q.kind and ref_id = q.ref_id;
      end if;
    else
      h := md5(rec::text);
      if c.ref_id is null or c.hash <> h then
        sid := public.valunivo_post('catalog', q.ref_id, left(coalesce(rec ->> 'name', rec ->> 'title', rec ->> 'unit_no', tbl), 120),
          jsonb_build_object('type', case when c.ref_id is null then 'INSERT' else 'UPDATE' end, 'table', tbl, 'schema', 'public', 'record', rec));
        if sid is null then exit; end if;
        par := coalesce(rec ->> 'project_id', rec ->> 'compound_id')::uuid;
        insert into public.valunivo_catalog (kind, ref_id, parent_id, hash, sent_at) values (q.kind, q.ref_id, par, h, now())
          on conflict (kind, ref_id) do update set parent_id = excluded.parent_id, hash = excluded.hash, sent_at = excluded.sent_at;
      end if;
    end if;
    if sid is not null then
      update public.valunivo_sends set alerted = true where id = sid;          -- no bell per item; the box shows the count
      n := n + 1;
    end if;
    delete from public.valunivo_queue where kind = q.kind and ref_id = q.ref_id;
  end loop;
  return n;
end $$;
revoke execute on function public.valunivo_catalog_run(int) from public, anon, authenticated;
grant execute on function public.valunivo_catalog_run(int) to service_role;

-- ------------------------------------------------------------------ the admin's box
create or replace function public.valunivo_status()
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.valunivo_config;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not allowed' using errcode = '42501'; end if;
  perform public.valunivo_check();
  select * into c from public.valunivo_config where id = 1;
  return jsonb_build_object(
    'active', c.active, 'url', c.url, 'has_key', c.key is not null,
    'key_hint', case when c.key is not null then '…' || right(c.key, 4) end, 'updated_at', c.updated_at,
    'net', to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null,
    'sent_today', (select count(*) from public.valunivo_sends where kind in ('lead', 'wa') and created_at > now() - interval '1 day'),
    'failed_today', (select count(*) from public.valunivo_sends where kind in ('lead', 'wa') and status = 'failed' and created_at > now() - interval '1 day'),
    'catalog', jsonb_build_object(
      'projects', (select count(*) from public.valunivo_catalog where kind in ('project', 'compound')),
      'units', (select count(*) from public.valunivo_catalog where kind in ('project_unit', 'compound_unit')),
      'properties', (select count(*) from public.valunivo_catalog where kind = 'property'),
      'queued', (select count(*) from public.valunivo_queue),
      'failed_today', (select count(*) from public.valunivo_sends where kind = 'catalog' and status = 'failed' and created_at > now() - interval '1 day')),
    'recent', coalesce((select jsonb_agg(x order by x.id desc) from (
      select id, kind, label, status, attempts, http_status, error, answer, created_at
        from public.valunivo_sends where kind <> 'catalog' order by id desc limit 15) x), '[]'::jsonb));
end $$;
revoke execute on function public.valunivo_status() from public, anon;
grant execute on function public.valunivo_status() to authenticated;

-- «ابعت المشاريع والعقارات من الأول»: everything is sent again (and what should not be there is removed).
create or replace function public.valunivo_catalog_resync()
returns int language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.valunivo_catalog set hash = '' where hash <> '';
  return public.valunivo_catalog_fill(null);
end $$;
revoke execute on function public.valunivo_catalog_resync() from public, anon;
grant execute on function public.valunivo_catalog_resync() to authenticated;

-- first fill + the scheduler
select public.valunivo_catalog_fill(null);
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'valunivo-catalog';
    perform cron.schedule('valunivo-catalog', '* * * * *', 'select public.valunivo_catalog_run()');
  end if;
exception when others then
  raise notice 'valunivo-catalog not scheduled: %', sqlerrm;
end $$;

commit;
