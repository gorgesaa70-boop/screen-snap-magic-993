-- فاليو عقار — إصدار 79: المكتب العقاري مسوق حصري (مشروعات/كمبوندات/مولات + اسم المطور). إضافة بس، ينفع يتشغل تاني. بعد 78.
--   20261215100000_office-exclusive-marketer.sql

begin;
-- A real-estate office works like a developer (release 79): it owns projects, compounds and malls as their
-- exclusive marketer, and writes the developer's name (a developer that has no account on the platform).

-- 1) The developer's name on projects and malls (compounds already have it).
alter table public.projects add column if not exists developer_name text
  check (developer_name is null or char_length(developer_name) <= 150);
alter table public.malls add column if not exists developer_name text
  check (developer_name is null or char_length(developer_name) <= 150);

-- 2) An office's owner and managers manage their projects / compounds like a developer's.
create or replace function public.current_developer_id()
returns uuid language sql stable security definer set search_path = public as $$
  select b.id from public.brokers b
  where b.id = public.current_broker_id() and b.account_type in ('developer', 'office') and b.suspended_at is null
    and public.current_member_role() in ('owner','manager')
$$;

-- 3) A compound can belong to a developer or to an office (its exclusive marketer).
create or replace function public.compounds_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare privileged boolean := public.has_role(auth.uid(), 'admin') or coalesce(auth.role(), '') = 'service_role' or auth.uid() is null;
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if not privileged then
      new.review_status := 'approved'; new.review_note := null; new.is_featured := false; new.handed_over_at := null;
    end if;
  else
    new.created_by := old.created_by;
    if not privileged then
      new.developer_id := old.developer_id;
      new.review_status := case when old.review_status = 'rejected' then 'pending' else old.review_status end;
      new.review_note := old.review_note;
      new.is_featured := old.is_featured;
      new.sort_order := old.sort_order;
      new.handed_over_at := old.handed_over_at;
    elsif new.developer_id is distinct from old.developer_id and new.developer_id is not null then
      new.handed_over_at := now();
    end if;
  end if;
  if new.developer_id is not null and not exists (select 1 from public.brokers b where b.id = new.developer_id and b.account_type in ('developer', 'office')) then
    raise exception 'الكمبوند لازم يتربط بحساب مطور أو مكتب عقاري' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 4) VALUNIVO gets the developer's name, not the office's, when an office markets the place.
create or replace function public.valunivo_item(_kind text, _id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if _kind = 'project' then
    select jsonb_build_object('id', p.id, 'name', p.name, 'developer', case when b.account_type = 'developer' then b.name else coalesce(nullif(p.developer_name, ''), b.name) end, 'city', p.city, 'area', p.area,
        'location', concat_ws('، ', nullif(p.area, ''), nullif(p.city, '')), 'delivery_date', p.delivery_date,
        'url', 'https://valueaqar.com/projects/' || p.id)
      into r from public.projects p left join public.brokers b on b.id = p.developer_id
      where p.id = _id and p.review_status = 'approved' and public.valunivo_account_on(p.developer_id);
  elsif _kind = 'compound' then
    select jsonb_build_object('id', c.id, 'name', c.name, 'developer', case when b.account_type = 'developer' then b.name else coalesce(nullif(c.developer_name, ''), b.name) end, 'city', c.city, 'area', c.area,
        'location', coalesce(nullif(c.location, ''), concat_ws('، ', nullif(c.area, ''), nullif(c.city, ''))), 'delivery_year', c.delivery_year,
        'url', 'https://valueaqar.com/compounds/' || c.id)
      into r from public.compounds c left join public.brokers b on b.id = c.developer_id
      where c.id = _id and c.is_active and c.review_status = 'approved' and public.valunivo_account_on(c.developer_id);
  elsif _kind = 'mall' then
    select jsonb_build_object('id', m.id, 'name', m.name, 'developer', case when b.account_type = 'developer' then b.name else coalesce(nullif(m.developer_name, ''), b.name) end, 'kind', 'mall', 'mall_kind', m.kind,
        'location', m.location, 'description', left(m.description, 1500), 'url', 'https://valueaqar.com/malls/' || m.id)
      into r from public.malls m left join public.brokers b on b.id = m.developer_id
      where m.id = _id and m.is_active and public.valunivo_account_on(m.developer_id);
  elsif _kind = 'project_unit' then
    select jsonb_build_object('id', u.id, 'valunivo_id', (select l.valunivo_id from public.valunivo_links l where l.va_id = u.id), 'project_id', u.project_id, 'unit_no', coalesce(nullif(u.code, ''), u.unit_no::text),
        'unit_type', u.unit_type, 'floor', u.floor, 'area_m2', u.size, 'price', u.price, 'rooms', u.rooms, 'baths', u.baths,
        'status', case u.status when 'unavailable' then 'inactive' else u.status end, 'notes', u.notes)
      into r from public.project_units u
      where u.id = _id and public.valunivo_item('project', u.project_id) is not null;
  elsif _kind = 'compound_unit' then
    select jsonb_build_object('id', u.id, 'valunivo_id', (select l.valunivo_id from public.valunivo_links l where l.va_id = u.id), 'compound_id', u.compound_id, 'unit_no', coalesce(nullif(u.unit_label, ''), nullif(u.code, ''), u.unit_no::text),
        'unit_type', u.unit_type, 'floor', u.floor, 'building', u.building, 'finishing', u.finishing, 'area_m2', u.size, 'price', u.price,
        'rooms', u.rooms, 'baths', u.baths, 'status', case u.status when 'unavailable' then 'inactive' else u.status end, 'notes', u.notes)
      into r from public.compound_units u
      where u.id = _id and public.valunivo_item('compound', u.compound_id) is not null;
  elsif _kind = 'property' then
    -- release 61: the account that posted it (VALUNIVO links it to a salesperson), its code, photos and description;
    -- inside a mall / compound that VALUNIVO has, it is a unit of it; the owner's name / phone only on Value Aqar's own listings.
    select jsonb_build_object('id', p.id, 'valunivo_id', (select l.valunivo_id from public.valunivo_links l where l.va_id = p.id), 'code', 'VA-' || p.listing_no, 'unit_no', p.unit_no, 'title', p.title, 'type', p.type, 'category', p.category,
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
commit;
