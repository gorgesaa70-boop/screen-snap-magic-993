-- Release 63: = supabase/migrations/20261211200000_mall-unit-no.sql inside one transaction.
begin;
-- Release 63 (2026-12-11): a mall unit's number apart from its name (owner: «عايز اسم الوحدة لوحده ورقم الوحدة لوحده»).
--   * properties.unit_no: the unit's number as the developer writes it (G5, F8, 12), typed by hand; null when none.
--   * Existing mall units whose name IS a number (G5, G-5-3) get it copied into unit_no (their name stays as it is).
--   * VALUNIVO: a listing goes with its unit_no (VALUNIVO takes unit_no first as the unit's number); a unit added there
--     to a mall keeps its number; a number changed there reaches the listing.
-- Additive only; safe to re-run.

alter table public.properties add column if not exists unit_no text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'properties_unit_no_len') then
    alter table public.properties add constraint properties_unit_no_len check (unit_no is null or char_length(unit_no) between 1 and 30);
  end if;
end $$;

update public.properties
   set unit_no = trim(title)
 where category = 'mall' and unit_no is null
   and char_length(trim(title)) <= 15 and trim(title) ~ '^[A-Za-z0-9٠-٩][A-Za-z0-9٠-٩./ -]*$';

create or replace function public.valunivo_apply(_c jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  ref text := _c ->> 'ref'; k text := _c ->> 'kind'; st text := nullif(lower(_c ->> 'state'), '');
  d jsonb := coalesce(_c -> 'data', '{}'::jsonb); _at timestamptz := nullif(_c ->> 'at', '')::timestamptz;
  rid uuid; tgt text; row_at timestamptz; owner uuid; label text; url text; vst text; nid uuid;
  pr numeric := nullif(regexp_replace(coalesce(d ->> 'price', ''), '[^0-9.]', '', 'g'), '')::numeric;
  ar numeric := nullif(regexp_replace(coalesce(d ->> 'area_m2', ''), '[^0-9.]', '', 'g'), '')::numeric;
  fl text := nullif(trim(d ->> 'floor'), ''); ut text := nullif(trim(d ->> 'unit_type'), ''); un text := nullif(trim(d ->> 'unit_no'), '');
begin
  perform set_config('valunivo.remote', '1', true);
  if ref is null or ref !~* '^valueaqar:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return 'skip: not a Value Aqar item'; end if;
  rid := substring(ref from 11)::uuid;

  -- a unit added in VALUNIVO to a project / compound / mall that came from here
  if k = 'new_unit' then
    if exists (select 1 from public.valunivo_links l where l.valunivo_id = d ->> 'valunivo_id') then return 'skip: already added'; end if;
    if exists (select 1 from public.projects where id = rid) then
      insert into public.project_units (project_id, unit_type, size, price, code, floor)
      values (rid, coalesce(ut, 'وحدة'), coalesce(ar, 0), pr, un, fl) returning id into nid;
      tgt := 'project_unit';
    elsif exists (select 1 from public.compounds where id = rid) then
      insert into public.compound_units (compound_id, unit_type, size, price, code, floor)
      values (rid, coalesce(ut, 'وحدة'), coalesce(ar, 0), pr, un, fl) returning id into nid;
      tgt := 'compound_unit';
    elsif exists (select 1 from public.malls where id = rid) then
      -- a mall's unit is a listing on the mall developer's account, waiting for the admin's review
      insert into public.properties (broker_id, mall_id, title, price, type, category, area, city, status, size, floor, review_status, unit_no)
      select m.developer_id, m.id, concat_ws(' ', coalesce(ut, 'وحدة'), un, '—', m.name), coalesce(pr, 0), coalesce(ut, 'محل'), 'mall',
             coalesce(nullif(m.location, ''), m.name), 'برج العرب', 'بيع', coalesce(ar, 0), fl, 'pending', left(un, 30)
        from public.malls m where m.id = rid returning id into nid;
      tgt := 'property';
    else
      return 'skip: project not found';
    end if;
    if d ->> 'valunivo_id' is not null then
      insert into public.valunivo_links (va_id, valunivo_id) values (nid, d ->> 'valunivo_id') on conflict (va_id) do nothing;
    end if;
    return 'ok: added ' || tgt || ' ' || nid;
  end if;

  if exists (select 1 from public.project_units where id = rid) then tgt := 'project_unit';
  elsif exists (select 1 from public.compound_units where id = rid) then tgt := 'compound_unit';
  elsif exists (select 1 from public.properties where id = rid) then tgt := 'property';
  elsif exists (select 1 from public.projects where id = rid) then tgt := 'project';
  elsif exists (select 1 from public.compounds where id = rid) then tgt := 'compound';
  elsif exists (select 1 from public.malls where id = rid) then tgt := 'mall';
  else return 'skip: not found';
  end if;

  -- a later edit made here wins over an older one from VALUNIVO
  row_at := case tgt
    when 'project_unit' then (select updated_at from public.project_units where id = rid)
    when 'compound_unit' then (select updated_at from public.compound_units where id = rid)
    when 'property' then (select updated_at from public.properties where id = rid)
    when 'project' then (select updated_at from public.projects where id = rid)
    when 'compound' then (select updated_at from public.compounds where id = rid) end;
  if _at is not null and row_at is not null and row_at > _at + interval '5 seconds' and st is null then
    return 'skip: changed here later';
  end if;

  if tgt in ('project_unit', 'compound_unit') then
    vst := case st when 'available' then 'available' when 'reserved' then 'reserved' when 'sold' then 'sold' when 'rented' then 'sold'
                   when 'withdrawn' then 'unavailable' when 'inactive' then 'unavailable' end;
    if tgt = 'project_unit' then
      update public.project_units u set status = coalesce(vst, u.status), price = coalesce(pr, u.price), size = coalesce(ar, u.size),
             floor = coalesce(fl, u.floor), unit_type = coalesce(ut, u.unit_type), code = coalesce(un, u.code)
       where u.id = rid;
      select p.developer_id, p.name || ' — وحدة ' || coalesce(nullif(u.code, ''), u.unit_no::text), '/projects/' || p.id
        into owner, label, url from public.project_units u join public.projects p on p.id = u.project_id where u.id = rid;
    else
      update public.compound_units u set status = coalesce(vst, u.status), price = coalesce(pr, u.price), size = coalesce(ar, u.size),
             floor = coalesce(fl, u.floor), unit_type = coalesce(ut, u.unit_type), code = coalesce(un, u.code)
       where u.id = rid;
      select c.developer_id, c.name || ' — وحدة ' || coalesce(nullif(u.unit_label, ''), nullif(u.code, ''), u.unit_no::text), '/compounds/' || c.id
        into owner, label, url from public.compound_units u join public.compounds c on c.id = u.compound_id where u.id = rid;
    end if;
  elsif tgt = 'property' then
    vst := case st when 'available' then 'available' when 'reserved' then 'reserved' when 'sold' then 'sold' when 'rented' then 'sold' end;
    update public.properties p set availability = coalesce(vst, p.availability), price = coalesce(pr, p.price), size = coalesce(ar, p.size),
           floor = coalesce(fl, p.floor), unit_no = coalesce(left(un, 30), p.unit_no), title = coalesce(nullif(trim(d ->> 'title'), ''), p.title),
           description = coalesce(nullif(trim(d ->> 'description'), ''), p.description)
     where p.id = rid;
    if st in ('withdrawn', 'inactive') then
      update public.properties set listed_until = now() where id = rid and (listed_until is null or listed_until > now());
      insert into public.valunivo_hidden (property_id) values (rid) on conflict do nothing;
    elsif vst is not null and exists (select 1 from public.valunivo_hidden where property_id = rid) then
      update public.properties set listed_until = null where id = rid;
      delete from public.valunivo_hidden where property_id = rid;
    end if;
    select p.broker_id, 'VA-' || p.listing_no || coalesce(' — وحدة ' || p.unit_no, '') || ' ' || p.title, '/properties/' || p.id into owner, label, url from public.properties p where p.id = rid;
  elsif tgt = 'project' then
    update public.projects set name = coalesce(nullif(trim(d ->> 'name'), ''), name),
           description = coalesce(nullif(trim(d ->> 'description'), ''), description) where id = rid;
    return 'ok: project';
  elsif tgt = 'compound' then
    update public.compounds set name = coalesce(nullif(trim(d ->> 'name'), ''), name), location = coalesce(nullif(trim(d ->> 'location'), ''), location),
           description = coalesce(nullif(trim(d ->> 'description'), ''), description) where id = rid;
    return 'ok: compound';
  else
    update public.malls set name = coalesce(nullif(trim(d ->> 'name'), ''), name), location = coalesce(nullif(trim(d ->> 'location'), ''), location),
           description = coalesce(nullif(trim(d ->> 'description'), ''), description) where id = rid;
    return 'ok: mall';
  end if;

  -- the owner and the admins hear about a reservation / sale / rent / withdrawal / its undoing
  if st in ('available', 'reserved', 'sold', 'rented', 'withdrawn') then
    insert into public.notifications (user_id, type, title, message, related_id, related_url)
    select distinct x.uid, x.t, 'VALUNIVO: ' || case st when 'reserved' then 'اتحجزت ' when 'sold' then 'اتباعت ' when 'rented' then 'اتأجرت '
                                   when 'withdrawn' then 'اتسحبت ' else 'رجعت متاحة ' end || coalesce(label, ''),
           'الحالة اتغيرت من VALUNIVO (سيستم المكتب).', rid, url
      from (select b.user_id as uid, 'request_status' as t from public.brokers b where b.id = owner and b.user_id is not null
            union all select ur.user_id, 'admin' from public.user_roles ur where ur.role::text = 'admin') x
     where x.uid is not null;
  end if;
  return 'ok: ' || tgt || coalesce(' ' || st, '');
end $$;

revoke execute on function public.valunivo_apply(jsonb) from public, anon, authenticated;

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

revoke execute on function public.valunivo_item(text, uuid) from public, anon, authenticated;
commit;
