-- فاليو عقار — إصدار 61: «حسابات السيلز على فاليو عقار» في VALUNIVO تظهر، والمولات تروح المشاريع.
-- * كل عقار بيتبعت معاه رقم حساب الوسيط واسمه، والكود VA-، والصور والوصف.
-- * الكمبوندات والمولات والمشروعات كلها بتروح «المشاريع» في VALUNIVO، والعقار اللي جوه مول أو كمبوند بيتبعت كوحدة فيه.
-- * اسم المالك ورقمه في عقارات فاليو عقار نفسها (من «اعرض عقارك») بس.
-- * كل المشاريع والعقارات بتتبعت تاني لوحدها. بعد إصدار 60. ينفع يتشغل تاني.
--   20261210200000_valunivo-listing-agents.sql

begin;
-- Release 61: VALUNIVO's «حسابات السيلز على فاليو عقار» was empty: a listing carried its broker's name, not his account id.
-- * A listing now carries the account that posted it (broker_id / broker_name), its VA- code, photos and description;
--   Value Aqar's own listings carry the owner's name / phone from «اعرض عقارك».
-- * Compounds, malls and projects all go to VALUNIVO's projects: malls are sent too now (as 'mall_projects'), and a
--   listing inside a mall or a compound goes as a unit of it (project_id = the mall / compound).
-- All projects and listings are sent again by the scheduler (release 60).

alter table public.valunivo_queue drop constraint if exists valunivo_queue_kind_check;
alter table public.valunivo_queue add constraint valunivo_queue_kind_check
  check (kind in ('project', 'compound', 'mall', 'project_unit', 'compound_unit', 'property'));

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
  elsif _kind = 'mall' then
    select jsonb_build_object('id', m.id, 'name', m.name, 'developer', b.name, 'kind', 'mall', 'mall_kind', m.kind,
        'location', m.location, 'description', left(m.description, 1500), 'url', 'https://valueaqar.com/malls/' || m.id)
      into r from public.malls m left join public.brokers b on b.id = m.developer_id
      where m.id = _id and m.is_active and public.valunivo_account_on(m.developer_id);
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
    -- release 61: the account that posted it (VALUNIVO links it to a salesperson), its code, photos and description;
    -- inside a mall / compound that VALUNIVO has, it is a unit of it; the owner's name / phone only on Value Aqar's own listings.
    select jsonb_build_object('id', p.id, 'code', 'VA-' || p.listing_no, 'title', p.title, 'type', p.type, 'category', p.category,
        'purpose', p.status, 'city', p.city, 'area', p.area, 'compound_name', c.name, 'mall_name', m.name,
        'location', concat_ws('، ', nullif(p.area, ''), nullif(p.city, '')),
        'price', p.price, 'area_m2', p.size, 'rooms', p.rooms, 'baths', p.baths, 'floor', p.floor, 'finishing', p.finishing,
        'furnished', p.furnished, 'payment_method', p.payment_method, 'description', left(p.description, 2500),
        'status', p.availability, 'listing_no', p.listing_no,
        'broker_id', p.broker_id, 'broker_name', b.name, 'broker', b.name,
        'image_url', p.image_url, 'images', case when cardinality(p.images) > 0 then to_jsonb(p.images[1:10]) end,
        'owner_name', case when p.broker_id is null then ol.name end, 'owner_phone', case when p.broker_id is null then ol.phone end,
        'project_id', coalesce(case when public.valunivo_item('mall', p.mall_id) is not null then p.mall_id end,
          case when public.valunivo_item('compound', p.compound_id) is not null then p.compound_id end), 'url', 'https://valueaqar.com/properties/' || p.id)
      into r from public.properties p left join public.brokers b on b.id = p.broker_id
        left join public.compounds c on c.id = p.compound_id left join public.malls m on m.id = p.mall_id left join public.leads ol on ol.id = p.owner_lead_id
      where p.id = _id and p.review_status = 'approved' and not p.hidden_by_plan and not p.is_demo and p.stale_hidden_at is null
        and (p.listed_until is null or p.listed_until > now()) and public.valunivo_account_on(p.broker_id);
  end if;
  return jsonb_strip_nulls(r);
end $$;
revoke execute on function public.valunivo_item(text, uuid) from public, anon, authenticated;

-- malls queue their changes too; a mall / compound that changes re-checks the listings inside it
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
    insert into public.valunivo_queue (kind, ref_id) select 'property', p.id from public.properties p where p.compound_id = rid on conflict do nothing;
  elsif tg_op = 'UPDATE' and k = 'mall' then
    insert into public.valunivo_queue (kind, ref_id) select 'property', p.id from public.properties p where p.mall_id = rid on conflict do nothing;
  end if;
  return null;
exception when others then
  perform public.log_app_error('server', left('valunivo_enqueue: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.valunivo_enqueue() from public, anon, authenticated;
drop trigger if exists valunivo_enqueue on public.malls;
create trigger valunivo_enqueue after insert or update or delete on public.malls for each row execute function public.valunivo_enqueue('mall');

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
    union all select 'mall', id from public.malls where _account is null or developer_id = _account
    union all select 'property', p.id from public.properties p join public.malls m on m.id = p.mall_id where _account is not null and m.developer_id = _account
    union all select kind, ref_id from public.valunivo_catalog where _account is null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.valunivo_catalog_fill(uuid) from public, anon, authenticated;

-- malls first with the projects ('mall_projects' so VALUNIVO files it as a project)
create or replace function public.valunivo_catalog_run(_limit int default 150)
returns int language plpgsql security definer set search_path = public as $$
declare q record; rec jsonb; c public.valunivo_catalog; h text; sid bigint; n int := 0;
  tbl text; par uuid;
begin
  if not exists (select 1 from public.valunivo_config where id = 1 and active and key is not null) then return 0; end if;
  for q in select * from public.valunivo_queue
      order by (kind in ('project', 'compound', 'mall')) desc, queued_at limit _limit for update skip locked loop
    tbl := case q.kind when 'project' then 'projects' when 'compound' then 'compounds' when 'mall' then 'mall_projects' when 'project_unit' then 'project_units'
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
      'projects', (select count(*) from public.valunivo_catalog where kind in ('project', 'compound', 'mall')),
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

-- every project and listing again with the new details
update public.valunivo_catalog set hash = '' where kind in ('project', 'compound', 'property') and hash <> '';
select public.valunivo_catalog_fill(null);

commit;
