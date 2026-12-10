-- فاليو عقار — إصدار 61: «حسابات السيلز على فاليو عقار» في VALUNIVO تظهر.
-- * كل عقار بيتبعت معاه رقم حساب الوسيط واسمه، والكود VA-، والصور والوصف. العقار اللي جوه كمبوند بيتبعت كعقار عادي.
-- * اسم المالك ورقمه في عقارات فاليو عقار نفسها (من «اعرض عقارك») بس.
-- * كل العقارات بتتبعت تاني لوحدها. بعد إصدار 60. ينفع يتشغل تاني.
--   20261210200000_valunivo-listing-agents.sql

begin;
-- Release 61: VALUNIVO's «حسابات السيلز على فاليو عقار» was empty: a listing carried its broker's name, not his account id.
-- A listing now carries the account that posted it (broker_id / broker_name), its VA- code, photos and description; one
-- inside a compound goes as a normal resale / rental (not as a project unit), and Value Aqar's own listings carry the
-- owner's name / phone from «اعرض عقارك». All listings are sent again by the scheduler (release 60).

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
    -- release 61: the account that posted it (VALUNIVO links it to a salesperson), its code, photos and description;
    -- a listing inside a compound is a resale / rental like any other (the compound is part of its address);
    -- the owner's name / phone only on Value Aqar's own listings (from «اعرض عقارك»), never on a broker's.
    select jsonb_build_object('id', p.id, 'code', 'VA-' || p.listing_no, 'title', p.title, 'type', p.type, 'category', p.category,
        'purpose', p.status, 'city', p.city, 'area', p.area, 'compound_name', c.name,
        'location', concat_ws('، ', nullif(p.area, ''), nullif(p.city, '')),
        'price', p.price, 'area_m2', p.size, 'rooms', p.rooms, 'baths', p.baths, 'floor', p.floor, 'finishing', p.finishing,
        'furnished', p.furnished, 'payment_method', p.payment_method, 'description', left(p.description, 2500),
        'status', p.availability, 'listing_no', p.listing_no,
        'broker_id', p.broker_id, 'broker_name', b.name, 'broker', b.name,
        'image_url', p.image_url, 'images', case when cardinality(p.images) > 0 then to_jsonb(p.images[1:10]) end,
        'owner_name', case when p.broker_id is null then ol.name end, 'owner_phone', case when p.broker_id is null then ol.phone end,
        'url', 'https://valueaqar.com/properties/' || p.id)
      into r from public.properties p left join public.brokers b on b.id = p.broker_id
        left join public.compounds c on c.id = p.compound_id left join public.leads ol on ol.id = p.owner_lead_id
      where p.id = _id and p.review_status = 'approved' and not p.hidden_by_plan and not p.is_demo and p.stale_hidden_at is null
        and (p.listed_until is null or p.listed_until > now()) and public.valunivo_account_on(p.broker_id);
  end if;
  return jsonb_strip_nulls(r);
end $$;
revoke execute on function public.valunivo_item(text, uuid) from public, anon, authenticated;

-- every listing again with the new details
update public.valunivo_catalog set hash = '' where kind = 'property' and hash <> '';
insert into public.valunivo_queue (kind, ref_id) select 'property', id from public.properties on conflict do nothing;

commit;
