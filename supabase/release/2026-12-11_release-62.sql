-- فاليو عقار — إصدار 62: اللي بيحصل في VALUNIVO بيظهر على الموقع.
-- * الموقع بيسحب تعديلات VALUNIVO كل دقيقة بالنهار (8 الصبح لـ 10 بالليل) وكل نص ساعة بالليل، بنفس المفتاح المتسجل.
-- * حجز ← محجوزة، تعاقد ← مباعة، إلغاء ← متاحة، تأجير ← اتأجر، سحب ← تتخفي، تعديلات السعر والمساحة والاسم، ووحدات جديدة.
-- * إشعار لصاحب الوحدة والأدمن. السجل مكتوب فيه VALUNIVO. بعد إصدار 61. ينفع يتشغل تاني.
--   20261211100000_valunivo-two-way.sql

begin;
-- Release 62: VALUNIVO → Value Aqar. What the office does in VALUNIVO shows on the site: a reservation, a contract, a
-- cancellation, a resale / rental deal, a withdrawn listing, edits to a unit / listing / project, a unit added to a project.
-- The site pulls VALUNIVO's changes (GET <hook>/changes?after=N, same x-value-key) every minute 08:00–21:59 Cairo and
-- every 30 minutes at night (VALUNIVO's database sleeps then). Nothing new to paste: it uses the key already saved.
-- A change from VALUNIVO is logged («VALUNIVO» in the audit log), tells the owner + the admins when a unit / listing is
-- reserved / sold / rented / back, and goes back to VALUNIVO like any change (VALUNIVO ignores its own echo).

alter table public.valunivo_config add column if not exists pull_after bigint not null default 0;
alter table public.valunivo_config add column if not exists pull_error text;
alter table public.valunivo_config add column if not exists pulled_at timestamptz;

-- the pulls on their way (pg_net answers a minute later)
create table if not exists public.valunivo_pulls (
  request_id bigint primary key,
  after bigint not null,
  created_at timestamptz not null default now()
);
-- every change received, once (VALUNIVO's change number)
create table if not exists public.valunivo_inbound (
  id bigint primary key,
  ref text not null,
  kind text not null,
  state text,
  data jsonb not null default '{}'::jsonb,
  at timestamptz,
  target text,
  target_id uuid,
  result text not null,
  received_at timestamptz not null default now()
);
create index if not exists valunivo_inbound_received_idx on public.valunivo_inbound (received_at desc);
-- a unit added in VALUNIVO ↔ the one made here (so VALUNIVO links it instead of adding it twice)
create table if not exists public.valunivo_links (
  va_id uuid primary key,
  valunivo_id text not null
);
-- listings hidden because VALUNIVO withdrew them (shown again when VALUNIVO offers them again)
create table if not exists public.valunivo_hidden (
  property_id uuid primary key references public.properties(id) on delete cascade,
  at timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['valunivo_pulls', 'valunivo_inbound', 'valunivo_links', 'valunivo_hidden'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- «who did it» in the audit log: VALUNIVO, while its changes are applied
create or replace function public.actor_label()
returns text language sql stable security definer set search_path = public as $$
  select case
    when coalesce(current_setting('valunivo.remote', true), '') = '1' then 'VALUNIVO'
    when auth.uid() is null then case when coalesce(auth.role(), '') = 'anon' then U&'\0632\0627\0626\0631' else U&'\0627\0644\0646\0638\0627\0645' end
    when public.has_role(auth.uid(), 'admin') then U&'\0623\062f\0645\0646'
    when public.is_staff() then U&'\0645\0648\0638\0641 \0641\0627\0644\064a\0648 \0639\0642\0627\0631'
    else coalesce(
      (select U&'\0635\0627\062d\0628 \062d\0633\0627\0628: ' || name from public.brokers where user_id = auth.uid() limit 1),
      (select U&'\0641\0631\064a\0642: ' || m.member_name || ' (' || b.name || ')' from public.my_membership() m join public.brokers b on b.id = m.company_id limit 1),
      U&'\0645\0633\062a\062e\062f\0645')
  end
$$;
revoke execute on function public.actor_label() from public, anon, authenticated;

-- one change from VALUNIVO → the site. Answers what it did ('ok: …' / 'skip: …').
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
      insert into public.properties (broker_id, mall_id, title, price, type, category, area, city, status, size, floor, review_status)
      select m.developer_id, m.id, concat_ws(' ', coalesce(ut, 'وحدة'), un, '—', m.name), coalesce(pr, 0), coalesce(ut, 'محل'), 'mall',
             coalesce(nullif(m.location, ''), m.name), 'برج العرب', 'بيع', coalesce(ar, 0), fl, 'pending'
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
           floor = coalesce(fl, p.floor), title = coalesce(nullif(trim(d ->> 'title'), ''), p.title),
           description = coalesce(nullif(trim(d ->> 'description'), ''), p.description)
     where p.id = rid;
    if st in ('withdrawn', 'inactive') then
      update public.properties set listed_until = now() where id = rid and (listed_until is null or listed_until > now());
      insert into public.valunivo_hidden (property_id) values (rid) on conflict do nothing;
    elsif vst is not null and exists (select 1 from public.valunivo_hidden where property_id = rid) then
      update public.properties set listed_until = null where id = rid;
      delete from public.valunivo_hidden where property_id = rid;
    end if;
    select p.broker_id, 'VA-' || p.listing_no || ' ' || p.title, '/properties/' || p.id into owner, label, url from public.properties p where p.id = rid;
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

-- every minute (daytime) / 30 minutes (night): read the last answer, apply its changes in order, ask for the next ones
create or replace function public.valunivo_pull_run()
returns int language plpgsql security definer set search_path = public as $$
declare c public.valunivo_config; p record; code int; body text; emsg text; tout boolean; got int; ch jsonb; js jsonb;
  n int := 0; res text; last bigint; rid bigint; base text;
begin
  select * into c from public.valunivo_config where id = 1;
  if c.id is null or not c.active or c.key is null then return 0; end if;
  if to_regprocedure('net.http_get(text,jsonb,jsonb,integer)') is null then return 0; end if;
  last := c.pull_after;
  for p in select * from public.valunivo_pulls order by request_id loop
    execute 'select status_code, content, error_msg, timed_out from net._http_response where id = $1'
      into code, body, emsg, tout using p.request_id;
    get diagnostics got = row_count;
    if got = 0 and p.created_at > now() - interval '3 minutes' then return n; end if;   -- still on its way
    delete from public.valunivo_pulls where request_id = p.request_id;
    if got = 1 and code = 200 then
      begin
        js := body::jsonb;
      exception when others then js := null;
      end;
      if js is null or jsonb_typeof(js -> 'changes') is distinct from 'array' then
        update public.valunivo_config set pull_error = 'answer not understood: ' || left(coalesce(body, ''), 200) where id = 1;
        continue;
      end if;
      for ch in select x from jsonb_array_elements(js -> 'changes') x order by (x ->> 'id')::bigint loop
        if (ch ->> 'id')::bigint <= last then continue; end if;
        begin
          res := public.valunivo_apply(ch);
        exception when others then
          res := 'error: ' || left(sqlerrm, 250);
        end;
        insert into public.valunivo_inbound (id, ref, kind, state, data, at, result)
        values ((ch ->> 'id')::bigint, coalesce(ch ->> 'ref', ''), coalesce(ch ->> 'kind', ''), ch ->> 'state', coalesce(ch -> 'data', '{}'::jsonb),
                nullif(ch ->> 'at', '')::timestamptz, res)
        on conflict (id) do nothing;
        last := (ch ->> 'id')::bigint;
        n := n + 1;
      end loop;
      update public.valunivo_config set pull_after = greatest(pull_after, last), pull_error = null, pulled_at = now() where id = 1;
    else
      update public.valunivo_config
         set pull_error = coalesce(code::text, 'no answer') || ' ' || left(coalesce(nullif(emsg, ''), case when tout then 'timeout' end, body, ''), 200)
       where id = 1;
    end if;
  end loop;
  base := regexp_replace(c.url, '/+$', '');
  execute 'select net.http_get(url := $1, params := ''{}''::jsonb, headers := $2, timeout_milliseconds := 15000)'
    into rid using base || '/changes?after=' || last || '&limit=200', jsonb_build_object('x-value-key', c.key);
  insert into public.valunivo_pulls (request_id, after) values (rid, last) on conflict do nothing;
  return n;
exception when others then
  perform public.log_app_error('server', left('valunivo_pull_run: ' || sqlerrm, 500), '', 'valunivo', '');
  return n;
end $$;
revoke execute on function public.valunivo_pull_run() from public, anon, authenticated;
grant execute on function public.valunivo_pull_run() to service_role;

-- a unit added in VALUNIVO carries its VALUNIVO id back, so VALUNIVO links it instead of adding it twice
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
    select jsonb_build_object('id', p.id, 'valunivo_id', (select l.valunivo_id from public.valunivo_links l where l.va_id = p.id), 'code', 'VA-' || p.listing_no, 'title', p.title, 'type', p.type, 'category', p.category,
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

-- the admin box: what came from VALUNIVO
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
    'inbound', jsonb_build_object(
      'today', (select count(*) from public.valunivo_inbound where received_at > now() - interval '1 day' and result like 'ok%'),
      'failed_today', (select count(*) from public.valunivo_inbound where received_at > now() - interval '1 day' and result like 'error%'),
      'last_at', (select max(received_at) from public.valunivo_inbound),
      'pulled_at', c.pulled_at, 'error', c.pull_error),
    'recent', coalesce((select jsonb_agg(x order by x.id desc) from (
      select id, kind, label, status, attempts, http_status, error, answer, created_at
        from public.valunivo_sends where kind <> 'catalog' order by id desc limit 15) x), '[]'::jsonb));
end $$;
revoke execute on function public.valunivo_status() from public, anon;
grant execute on function public.valunivo_status() to authenticated;

-- the scheduler: every minute 08:00–21:59 Cairo, every 30 minutes at night
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('valunivo-pull', 'valunivo-pull-night');
    perform cron.schedule('valunivo-pull', '* 6-19 * * *', 'select public.valunivo_pull_run()');
    perform cron.schedule('valunivo-pull-night', '*/30 0-5,20-23 * * *', 'select public.valunivo_pull_run()');
  end if;
exception when others then
  raise notice 'valunivo-pull not scheduled: %', sqlerrm;
end $$;

commit;
