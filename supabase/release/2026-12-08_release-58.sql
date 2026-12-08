-- فاليو عقار — إصدار 58: الربط مع VALUNIVO (سيستم المبيعات بتاع المكتب).
-- * كل ليد جديد (استفسار، طلب، اعرض عقارك، استثمار، اليدوي والمستورد) بيتبعت لـ VALUNIVO لوحده، ماعدا ليد عقار الوسيط.
-- * كل رسالة واتساب على رقم الشركة (العميل والبوت والفريق) بتتبعت، ماعدا محادثة صاحب الإعلان.
-- * مقفول لحد ما الأدمن يلزق المفتاح ويشغّله من لوحة الإدارة ← الإعدادات ← الربط مع VALUNIVO.
-- إضافة بس، ينفع يتشغل تاني. بعد إصدار 57. محتاج Publish للخانة في لوحة الإدارة.
--   20261208100000_valunivo-sync.sql

begin;
-- Value Aqar → VALUNIVO (the office's sales system): every new lead and every WhatsApp message goes there by itself.
-- * valunivo_config: on/off, VALUNIVO's address and its key (pasted by the admin; never readable from the site).
-- * leads: a new lead is posted to VALUNIVO (all kinds: inquiry / request / listing / investment, the admin's manual
--   leads and Excel imports too) with a readable summary in «details». Not sent: a lead on a broker's listing or one
--   sent to a broker from his page (that client is the broker's), and an import row the admin un-ticked
--   («ابعت لـ VALUNIVO», leads.valunivo_sync = false — only the team can set it).
-- * wa_messages: every message of the business number (client / bot / team) is posted too; VALUNIVO puts it in the
--   client's lead («واتساب» tab). A listing owner's chat stays here.
-- * valunivo_sends: what was sent and VALUNIVO's answer. A failed send is retried (3 tries); after that the admins
--   get a bell notification with the client's name. Checked every minute inside the database (pg_cron).
-- pg_net posts after the commit, so saving a lead / a message never waits for VALUNIVO and never fails because of it.
-- Additive only; re-runnable. Off until the admin pastes the key and turns it on.

create table if not exists public.valunivo_config (
  id int primary key default 1 check (id = 1),
  active boolean not null default false,
  url text not null default 'https://valunivo.vercel.app/public/hooks/valueaqar'
    check (url ~ '^https://[^[:space:]]+$' and length(url) <= 300),
  key text check (key is null or length(key) between 16 and 200),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.valunivo_config (id) values (1) on conflict (id) do nothing;
alter table public.valunivo_config enable row level security;
revoke all on public.valunivo_config from public, anon, authenticated;
grant all on public.valunivo_config to service_role;

create table if not exists public.valunivo_sends (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('lead', 'wa', 'test')),
  ref_id uuid,
  label text,
  payload jsonb not null,
  request_id bigint,
  attempts int not null default 1,
  status text not null default 'sent' check (status in ('sent', 'ok', 'failed')),
  http_status int,
  error text,
  answer text,
  alerted boolean not null default false,
  created_at timestamptz not null default now(),
  sent_at timestamptz not null default now(),
  checked_at timestamptz
);
create index if not exists valunivo_sends_open on public.valunivo_sends (sent_at) where status = 'sent';
create index if not exists valunivo_sends_time on public.valunivo_sends (created_at desc);
alter table public.valunivo_sends enable row level security;
revoke all on public.valunivo_sends from public, anon, authenticated;
grant all on public.valunivo_sends to service_role;

-- «ابعت لـ VALUNIVO» on an import; a visitor can never switch it off (the trigger below puts it back).
alter table public.leads add column if not exists valunivo_sync boolean not null default true;

create or replace function public.leads_valunivo_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.valunivo_sync and not (public.has_role(auth.uid(), 'admin') or public.is_staff() or coalesce(auth.role(), '') = 'service_role') then
    new.valunivo_sync := true;
  end if;
  return new;
end $$;
drop trigger if exists leads_valunivo_guard on public.leads;
create trigger leads_valunivo_guard before insert on public.leads for each row execute function public.leads_valunivo_guard();

-- One post (or a retry of send _again). Returns the send's id, or null when the link is off / pg_net is missing.
create or replace function public.valunivo_post(_kind text, _ref uuid, _label text, _payload jsonb, _again bigint default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare c public.valunivo_config; rid bigint; sid bigint;
begin
  select * into c from public.valunivo_config where id = 1;
  if c.id is null or not c.active or c.key is null then return null; end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return null; end if;
  execute 'select net.http_post(url := $1, body := $2, params := ''{}''::jsonb, headers := $3, timeout_milliseconds := 15000)'
    into rid using c.url, _payload, jsonb_build_object('Content-Type', 'application/json', 'x-value-key', c.key);
  if _again is null then
    insert into public.valunivo_sends (kind, ref_id, label, payload, request_id) values (_kind, _ref, left(_label, 120), _payload, rid)
    returning id into sid;
  else
    update public.valunivo_sends set request_id = rid, attempts = attempts + 1, status = 'sent', sent_at = now(), checked_at = null
     where id = _again returning id into sid;
  end if;
  return sid;
exception when others then
  perform public.log_app_error('server', left('valunivo_post: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.valunivo_post(text, uuid, text, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.valunivo_post(text, uuid, text, jsonb, bigint) to service_role;

-- The lead as VALUNIVO reads it: name, phone, «details» summing up everything, and the listing / project it is about.
create or replace function public.valunivo_lead_payload(l public.leads)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare j jsonb := to_jsonb(l); parts text[] := '{}'; v text; proj_id uuid; proj_name text; unit_id uuid; unit_txt text;
begin
  parts := parts || case l.kind when 'inquiry' then 'استفسار' when 'request' then 'طلب عقار' when 'listing' then 'صاحب عقار عايز يعرض'
                                when 'investment' then 'طلب استثمار' else 'طلب' end;
  v := case j ->> 'purpose' when 'sale' then 'شراء' when 'rent' then 'إيجار' when 'summer' then 'مصيف' else null end;
  if v is not null then parts := parts || v; end if;
  if nullif(trim(j ->> 'property_type'), '') is not null then parts := parts || (j ->> 'property_type'); end if;
  if nullif(trim(j ->> 'area'), '') is not null then parts := parts || (j ->> 'area'); end if;
  if (j ->> 'size_m2') is not null then parts := parts || ((j ->> 'size_m2') || ' م²'); end if;
  if (j ->> 'budget') is not null then parts := parts || ('الميزانية ' || to_char((j ->> 'budget')::numeric, 'FM999,999,999,990') || ' ج.م'); end if;
  if (j ->> 'asking_price') is not null then parts := parts || ('السعر المطلوب ' || to_char((j ->> 'asking_price')::numeric, 'FM999,999,999,990') || ' ج.م'); end if;
  if l.property_id is not null then
    select title into v from public.properties where id = l.property_id;
    if v is not null then parts := parts || ('العقار: ' || v); end if;
  end if;
  if (j ->> 'project_id') is not null then
    proj_id := (j ->> 'project_id')::uuid;
    select name into proj_name from public.projects where id = proj_id;
    if (j ->> 'project_unit_id') is not null then
      unit_id := (j ->> 'project_unit_id')::uuid;
      select coalesce(nullif(code, ''), unit_type) into unit_txt from public.project_units where id = unit_id;
    end if;
  elsif (j ->> 'compound_id') is not null then
    proj_id := (j ->> 'compound_id')::uuid;
    select name into proj_name from public.compounds where id = proj_id;
    if (j ->> 'compound_unit_id') is not null then
      unit_id := (j ->> 'compound_unit_id')::uuid;
      select coalesce(nullif(code, ''), unit_type) into unit_txt from public.compound_units where id = unit_id;
    end if;
  end if;
  if proj_name is not null then parts := parts || ('المشروع: ' || proj_name); end if;
  if unit_txt is not null then parts := parts || ('الوحدة: ' || unit_txt); end if;
  if (j ->> 'opportunity_id') is not null then
    select title into v from public.investment_opportunities where id = (j ->> 'opportunity_id')::uuid;
    if v is not null then parts := parts || ('الفرصة: ' || v); end if;
  end if;
  if nullif(trim(j ->> 'source_note'), '') is not null then parts := parts || (j ->> 'source_note'); end if;
  if nullif(trim(l.details), '') is not null then parts := parts || trim(l.details); end if;
  return jsonb_build_object('type', 'INSERT', 'table', 'leads', 'schema', 'public', 'record', jsonb_strip_nulls(jsonb_build_object(
    'id', l.id, 'name', l.name, 'phone', l.phone, 'kind', l.kind,
    'details', left(array_to_string(parts, ' — '), 1900),
    'property_id', l.property_id, 'project_id', proj_id, 'project_name', proj_name,
    'unit_id', case when l.property_id is null then unit_id end)));
exception when others then
  -- a column this function reads was changed: still send the basics
  return jsonb_build_object('type', 'INSERT', 'table', 'leads', 'schema', 'public', 'record',
    jsonb_strip_nulls(jsonb_build_object('id', l.id, 'name', l.name, 'phone', l.phone, 'details', l.details, 'property_id', l.property_id)));
end $$;
revoke execute on function public.valunivo_lead_payload(public.leads) from public, anon, authenticated;
grant execute on function public.valunivo_lead_payload(public.leads) to service_role;

create or replace function public.leads_to_valunivo()
returns trigger language plpgsql security definer set search_path = public as $$
declare b public.brokers;
begin
  if not new.valunivo_sync then return null; end if;
  if not exists (select 1 from public.valunivo_config where id = 1 and active and key is not null) then return null; end if;
  -- the broker's client stays the broker's: sent to him from his page, or about his listing
  if (to_jsonb(new) ->> 'via_broker_id') is not null then return null; end if;
  if new.property_id is not null then
    select b2.* into b from public.properties p join public.brokers b2 on b2.id = p.broker_id where p.id = new.property_id;
    if b.id is not null and b.account_type in ('individual', 'office') and not coalesce(public.has_role(b.user_id, 'admin'), false) then
      return null;
    end if;
  end if;
  perform public.valunivo_post('lead', new.id, new.name, public.valunivo_lead_payload(new));
  return null;
exception when others then
  perform public.log_app_error('server', left('leads_to_valunivo: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.leads_to_valunivo() from public, anon, authenticated;
drop trigger if exists leads_to_valunivo on public.leads;
create trigger leads_to_valunivo after insert on public.leads for each row execute function public.leads_to_valunivo();

create or replace function public.wa_to_valunivo()
returns trigger language plpgsql security definer set search_path = public as $$
declare conv public.wa_conversations;
begin
  if new.sender = 'owner' or coalesce(trim(new.body), '') = '' then return null; end if;
  if not exists (select 1 from public.valunivo_config where id = 1 and active and key is not null) then return null; end if;
  select * into conv from public.wa_conversations where phone = new.phone;
  -- a chat handed to a listing's owner stays between them here
  if (to_jsonb(conv) ->> 'owner_broker_id') is not null then return null; end if;
  perform public.valunivo_post('wa', new.id, coalesce(conv.name, '+' || new.phone), jsonb_build_object('type', 'INSERT', 'table', 'wa_messages', 'schema', 'public',
    'record', jsonb_strip_nulls(jsonb_build_object('id', new.id, 'phone', new.phone, 'name', conv.name, 'direction', new.direction,
      'sender', new.sender, 'body', new.body, 'wa_message_id', new.wa_message_id, 'created_at', new.created_at))));
  return null;
exception when others then
  perform public.log_app_error('server', left('wa_to_valunivo: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.wa_to_valunivo() from public, anon, authenticated;
drop trigger if exists wa_to_valunivo on public.wa_messages;
create trigger wa_to_valunivo after insert on public.wa_messages for each row execute function public.wa_to_valunivo();

-- VALUNIVO's answers: OK → done; refused / no answer → tried again (3 tries in all), then the admins are told.
-- _now is only for tests.
create or replace function public.valunivo_check(_now timestamptz default now())
returns int language plpgsql security definer set search_path = public as $$
declare s record; code int; body text; emsg text; tout boolean; got int; n int := 0; err text;
begin
  if to_regclass('net._http_response') is null then return 0; end if;
  for s in select * from public.valunivo_sends where status = 'sent' and sent_at < _now - interval '5 seconds'
           order by sent_at limit 200 for update skip locked loop
    code := null; body := null; emsg := null; tout := null; got := 0;
    if s.request_id is not null then
      execute 'select status_code, content, error_msg, timed_out from net._http_response where id = $1'
        into code, body, emsg, tout using s.request_id;
      get diagnostics got = row_count;
    end if;
    if got = 0 and s.sent_at > _now - interval '5 minutes' then continue; end if;   -- not answered yet
    if code between 200 and 299 then
      update public.valunivo_sends set status = 'ok', http_status = code, error = null, answer = left(body, 300), checked_at = _now where id = s.id;
    else
      err := coalesce(nullif(emsg, ''), case when tout then 'timeout' end, left(body, 300), 'no answer');
      -- a wrong key / a bad phone won't get better by trying again
      if s.attempts < 3 and coalesce(code, 0) not in (400, 401, 403, 404, 422) then
        update public.valunivo_sends set http_status = code, error = left(err, 300), checked_at = _now where id = s.id;
        perform public.valunivo_post(s.kind, s.ref_id, s.label, s.payload, s.id);
      else
        update public.valunivo_sends set status = 'failed', http_status = code, error = left(err, 300), checked_at = _now where id = s.id;
        if s.kind <> 'test' and not s.alerted then
          insert into public.notifications (user_id, type, title, message, related_id, related_url)
          select distinct ur.user_id, 'admin',
                 case s.kind when 'lead' then 'ليد موصلش لـ VALUNIVO: ' else 'رسالة واتساب موصلتش لـ VALUNIVO: ' end || coalesce(s.label, ''),
                 'VALUNIVO رد بـ ' || coalesce(code::text, 'مفيش رد') || ' — ' || left(err, 150) || '. شوف «الربط مع VALUNIVO».',
                 case when s.kind = 'lead' then s.ref_id end, '/admin?tab=valunivo'
            from public.user_roles ur where ur.role::text = 'admin';
          update public.valunivo_sends set alerted = true where id = s.id;
        end if;
      end if;
    end if;
    n := n + 1;
  end loop;
  delete from public.valunivo_sends where status = 'ok' and created_at < _now - interval '30 days';
  return n;
end $$;
revoke execute on function public.valunivo_check(timestamptz) from public, anon, authenticated;
grant execute on function public.valunivo_check(timestamptz) to service_role;

-- ------------------------------------------------------------------ the admin's box («الإعدادات ← الربط مع VALUNIVO»)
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
    'sent_today', (select count(*) from public.valunivo_sends where kind <> 'test' and created_at > now() - interval '1 day'),
    'failed_today', (select count(*) from public.valunivo_sends where kind <> 'test' and status = 'failed' and created_at > now() - interval '1 day'),
    'recent', coalesce((select jsonb_agg(x order by x.id desc) from (
      select id, kind, label, status, attempts, http_status, error, answer, created_at
        from public.valunivo_sends order by id desc limit 15) x), '[]'::jsonb));
end $$;
revoke execute on function public.valunivo_status() from public, anon;
grant execute on function public.valunivo_status() to authenticated;

-- _key null = keep the saved one
create or replace function public.valunivo_save(_active boolean, _url text, _key text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not allowed' using errcode = '42501'; end if;
  if _active and _key is null and not exists (select 1 from public.valunivo_config where id = 1 and key is not null) then
    raise exception 'الصق مفتاح VALUNIVO الأول' using errcode = '22023';
  end if;
  update public.valunivo_config set active = _active, url = coalesce(nullif(trim(_url), ''), url),
         key = coalesce(nullif(trim(_key), ''), key), updated_at = now(), updated_by = auth.uid() where id = 1;
end $$;
revoke execute on function public.valunivo_save(boolean, text, text) from public, anon;
grant execute on function public.valunivo_save(boolean, text, text) to authenticated;

-- «جرّب الربط»: checks the address and the key only (VALUNIVO answers «table ping» and adds nothing).
create or replace function public.valunivo_test()
returns bigint language plpgsql security definer set search_path = public as $$
declare sid bigint;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not allowed' using errcode = '42501'; end if;
  sid := public.valunivo_post('test', null, 'تجربة الربط', jsonb_build_object('type', 'INSERT', 'table', 'ping', 'record', '{}'::jsonb));
  if sid is null then raise exception 'الربط متوقف أو المفتاح مش متسجل' using errcode = '22023'; end if;
  return sid;
end $$;
revoke execute on function public.valunivo_test() from public, anon;
grant execute on function public.valunivo_test() to authenticated;

-- Every minute (where pg_cron exists — Lovable Cloud / Supabase; skipped in local test databases).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'valunivo-check';
    perform cron.schedule('valunivo-check', '* * * * *', 'select public.valunivo_check()');
  end if;
exception when others then
  raise notice 'valunivo-check not scheduled: %', sqlerrm;
end $$;

commit;
