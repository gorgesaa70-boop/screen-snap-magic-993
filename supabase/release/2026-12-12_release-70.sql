-- Release 70 (apply after release 69): shared housing — requests reach the owner, who answers inside the platform.
begin;

-- Shared housing phase 2 (release 70): a request on an owner's listing reaches the owner, who answers inside the
-- platform. The owner never sees the tenant's phone and the tenant never sees the owner's: they talk in a thread on
-- the request, numbers, emails and links in it are hidden, and Value Aqar's team reads and can join every thread.
-- Workers say where they work and their shift, students their university and how long they stay.
-- No answer from the owner in 24 hours: one reminder to the owner and a heads-up to the shared-housing team.
-- Re-runnable. After release 69.

-- 1) Requests: who owns the listing, the owner's answer, and the tenant's details.
alter table public.shared_requests add column if not exists owner_id uuid references auth.users(id) on delete set null;
alter table public.shared_requests add column if not exists owner_stage text;
alter table public.shared_requests add column if not exists owner_replied_at timestamptz;
alter table public.shared_requests add column if not exists owner_reminded_at timestamptz;
alter table public.shared_requests add column if not exists workplace text;
alter table public.shared_requests add column if not exists shift text;
alter table public.shared_requests add column if not exists stay text;
alter table public.shared_requests add column if not exists move_in date;
alter table public.shared_requests drop constraint if exists shared_requests_owner_stage_check;
alter table public.shared_requests add constraint shared_requests_owner_stage_check check (owner_stage is null or owner_stage in ('available','viewing','agreed','unavailable'));
alter table public.shared_requests drop constraint if exists shared_requests_workplace_check;
alter table public.shared_requests add constraint shared_requests_workplace_check check (workplace is null or char_length(workplace) <= 120);
alter table public.shared_requests drop constraint if exists shared_requests_shift_check;
alter table public.shared_requests add constraint shared_requests_shift_check check (shift is null or shift in ('morning','evening','night','rotating'));
alter table public.shared_requests drop constraint if exists shared_requests_stay_check;
alter table public.shared_requests add constraint shared_requests_stay_check check (stay is null or stay in ('month','term','year','open'));
create index if not exists shared_requests_owner on public.shared_requests (owner_id, created_at desc) where owner_id is not null;

-- The thread between the owner, the tenant and the team.
create table if not exists public.shared_request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.shared_requests(id) on delete cascade,
  sender text not null check (sender in ('owner','customer','staff')),
  sender_id uuid,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists shared_request_messages_request on public.shared_request_messages (request_id, created_at);
alter table public.shared_request_messages enable row level security;
revoke all on public.shared_request_messages from anon, authenticated;
grant all on public.shared_request_messages to service_role;
-- Read and written only through the functions below.

-- Phone numbers and WhatsApp/Telegram links are hidden with mask_contacts (the lead chat rule); emails too here.
create or replace function public.shared_mask(_t text)
returns text language sql immutable set search_path = public as $q$
  select regexp_replace((public.mask_contacts(_t)).body, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[إيميل مخفي]', 'g')
$q$;
revoke execute on function public.shared_mask(text) from public, anon, authenticated;

-- Same as release 69, plus: the request takes the listing's owner, and a visitor can't set the owner's fields.
create or replace function public.shared_requests_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare ug text; uo uuid; n int;
begin
  new.phone := coalesce(public.normalize_phone(new.phone), new.phone);
  if new.unit_id is not null and (tg_op = 'INSERT' or new.unit_id is distinct from old.unit_id) then
    select gender, owner_id into ug, uo from public.shared_units where id = new.unit_id;
    if ug is not null and new.gender is not null and new.gender <> ug then
      raise exception '%', case ug when 'men' then 'السكن ده للرجالة بس' else 'السكن ده للسيدات بس' end using errcode = '22023';
    end if;
    if tg_op = 'INSERT' and new.gender is null then new.gender := ug; end if;
    new.owner_id := uo;
    if tg_op = 'UPDATE' then new.owner_stage := null; new.owner_replied_at := null; new.owner_reminded_at := null; end if;
  elsif new.unit_id is null then
    new.owner_id := null;
  end if;
  if tg_op = 'INSERT' and not public.staff_can('shared', 'edit') then
    select count(*) into n from public.shared_requests where phone = new.phone and created_at > now() - interval '1 day';
    if n >= 3 then raise exception 'بعت طلبات كتير النهارده، جرّب بكرة أو كلّمنا' using errcode = 'P0001'; end if;
    new.stage := 'new'; new.admin_notes := null; new.customer_id := auth.uid();
    new.owner_stage := null; new.owner_replied_at := null; new.owner_reminded_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.shared_requests_guard() from public, anon, authenticated;

-- A new request (or one the team moves to an owner's listing) reaches the owner.
create or replace function public.notify_shared_request_owner()
returns trigger language plpgsql security definer set search_path = public as $$
declare no text := 'H-' || lpad(new.request_no::text, 6, '0'); ttl text;
begin
  if new.owner_id is null or (tg_op = 'UPDATE' and new.owner_id is not distinct from old.owner_id) then return null; end if;
  select title into ttl from public.shared_units where id = new.unit_id;
  perform public.notify_user(new.owner_id, 'new_request', 'طلب جديد على سكنك',
    no || ' — ' || coalesce(ttl, '') || ' · ' || case new.who when 'student' then 'طالب' when 'company' then 'شركة' else 'عامل' end,
    new.id, '/my-listings?shared=requests');
  return null;
end $$;
revoke execute on function public.notify_shared_request_owner() from public, anon, authenticated;
drop trigger if exists notify_shared_request_owner on public.shared_requests;
create trigger notify_shared_request_owner after insert or update on public.shared_requests for each row execute function public.notify_shared_request_owner();

-- Who is this account on the request: the owner, the tenant, the team, or nobody.
create or replace function public.shared_request_role(_request uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null or r.id is null then null
    when r.owner_id = auth.uid() then 'owner'
    when r.customer_id = auth.uid() or (public.my_phone() is not null and r.phone = public.my_phone()) then 'customer'
    when public.staff_can('shared', 'view') then 'staff'
  end
  from (select 1) one left join public.shared_requests r on r.id = _request
$$;
revoke execute on function public.shared_request_role(uuid) from public, anon;
grant execute on function public.shared_request_role(uuid) to authenticated;

-- Tell the other side of the thread. A tenant without an account gets a WhatsApp from Value Aqar (no contacts in it).
create or replace function public.shared_tell_customer(_r public.shared_requests, _title text, _msg text)
returns void language plpgsql security definer set search_path = public as $$
declare cust uuid := coalesce(_r.customer_id, public.phone_user_id(_r.phone));
begin
  if cust is not null then
    if cust is distinct from auth.uid() then perform public.notify_user(cust, 'request_status', _title, _msg, _r.id, '/my-requests'); end if;
  elsif _r.phone is not null and not exists (select 1 from public.wa_outbox o where o.kind = 'customer' and o.phone = _r.phone and o.title = _title and o.created_at > now() - interval '6 hours') then
    insert into public.wa_outbox (kind, phone, title, message)
    values ('customer', _r.phone, left(_title, 200), left(_msg || ' — ادخل valueaqar.com/my-requests برقمك عشان تشوف الرد وترد.', 500));
  end if;
end $$;
revoke execute on function public.shared_tell_customer(public.shared_requests, text, text) from public, anon, authenticated;

-- 2) The thread.
create or replace function public.shared_thread(_request uuid)
returns table (id uuid, sender text, body text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = public as $$
  select m.id, m.sender, m.body, m.created_at, m.sender_id = auth.uid()
  from public.shared_request_messages m
  where m.request_id = _request and public.shared_request_role(_request) is not null
  order by m.created_at limit 300
$$;
revoke execute on function public.shared_thread(uuid) from public, anon;
grant execute on function public.shared_thread(uuid) to authenticated;

create or replace function public.shared_send(_request uuid, _body text)
returns void language plpgsql security definer set search_path = public as $$
declare who text := public.shared_request_role(_request); r public.shared_requests; b text; n int; no text; ttl text;
begin
  if who is null then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if who = 'staff' and not public.staff_can('shared', 'edit') then raise exception 'غير مسموح' using errcode = '42501'; end if;
  b := btrim(left(coalesce(_body, ''), 1000));
  if b = '' then raise exception 'اكتب الرسالة' using errcode = '22023'; end if;
  if who <> 'staff' then b := public.shared_mask(b); end if;
  select count(*) into n from public.shared_request_messages m where m.request_id = _request and m.sender_id = auth.uid() and m.created_at > now() - interval '1 day';
  if n >= 30 then raise exception 'رسايل كتير النهارده، كمّل بكرة' using errcode = 'P0001'; end if;
  select * into r from public.shared_requests where id = _request;
  insert into public.shared_request_messages (request_id, sender, sender_id, body) values (_request, who, auth.uid(), b);
  no := 'H-' || lpad(r.request_no::text, 6, '0');
  select title into ttl from public.shared_units where id = r.unit_id;
  if who in ('customer','staff') and r.owner_id is not null and r.owner_id is distinct from auth.uid() then
    perform public.notify_user(r.owner_id, 'new_message', case who when 'staff' then 'رسالة من فاليو عقار على طلب سكن' else 'رسالة جديدة على طلب السكن' end,
      no || ' — ' || left(b, 120), r.id, '/my-listings?shared=requests');
  end if;
  if who = 'customer' and r.owner_id is null then
    perform public.notify_team('admin', 'رسالة جديدة على طلب سكن', no || ' — ' || left(b, 120), r.id, '/admin?tab=shared_requests');
  end if;
  if who in ('owner','staff') then
    perform public.shared_tell_customer(r, case who when 'owner' then 'رد من صاحب السكن' else 'رسالة من فاليو عقار على طلب السكن' end,
      no || ' — ' || coalesce(ttl, 'سكن مشترك'));
  end if;
end $$;
revoke execute on function public.shared_send(uuid, text) from public, anon;
grant execute on function public.shared_send(uuid, text) to authenticated;

-- 3) The owner's side: their requests (never the tenant's phone), and their answer.
create or replace function public.my_shared_listing_requests()
returns table (id uuid, request_no bigint, unit_id uuid, unit_title text, name text, who text, gender text, people integer,
  near text, budget numeric, workplace text, shift text, stay text, move_in date, owner_stage text, created_at timestamptz,
  messages integer, last_sender text)
language sql stable security definer set search_path = public as $$
  select r.id, r.request_no, r.unit_id, u.title, r.name, r.who, r.gender, r.people, r.near, r.budget, r.workplace, r.shift, r.stay, r.move_in,
    r.owner_stage, r.created_at,
    (select count(*)::int from public.shared_request_messages m where m.request_id = r.id),
    (select m.sender from public.shared_request_messages m where m.request_id = r.id order by m.created_at desc limit 1)
  from public.shared_requests r left join public.shared_units u on u.id = r.unit_id
  where auth.uid() is not null and r.owner_id = auth.uid() and r.stage not in ('cancelled')
  order by r.created_at desc limit 200
$$;
revoke execute on function public.my_shared_listing_requests() from public, anon;
grant execute on function public.my_shared_listing_requests() to authenticated;

create or replace function public.shared_owner_reply(_request uuid, _stage text, _message text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.shared_requests; no text; title text;
begin
  select * into r from public.shared_requests where id = _request for update;
  if r.id is null or r.owner_id is distinct from auth.uid() or auth.uid() is null then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if _stage is null or _stage not in ('available','viewing','agreed','unavailable') then raise exception 'اختار الرد' using errcode = '22023'; end if;
  update public.shared_requests set owner_stage = _stage, owner_replied_at = now() where id = _request;
  if nullif(btrim(coalesce(_message, '')), '') is not null then
    insert into public.shared_request_messages (request_id, sender, sender_id, body)
    values (_request, 'owner', auth.uid(), public.shared_mask(btrim(left(_message, 1000))));
  end if;
  if _stage is distinct from r.owner_stage then
    no := 'H-' || lpad(r.request_no::text, 6, '0');
    title := case _stage when 'available' then 'صاحب السكن رد: المكان متاح' when 'viewing' then 'صاحب السكن عايز يحدد معاينة'
      when 'agreed' then 'صاحب السكن وافق ✓' else 'صاحب السكن: المكان مش متاح' end;
    perform public.shared_tell_customer(r, title, no);
    perform public.notify_team('admin', 'رد صاحب سكن: ' || title, no, r.id, '/admin?tab=shared_requests');
  end if;
end $$;
revoke execute on function public.shared_owner_reply(uuid, text, text) from public, anon;
grant execute on function public.shared_owner_reply(uuid, text, text) to authenticated;

-- 4) The tenant's side: same as my_shared_requests (release 52) plus the owner's answer and the thread size.
create or replace function public.my_shared_requests_v2()
returns table (id uuid, request_no bigint, stage text, unit_title text, near text, created_at timestamptz, owner_stage text, has_owner boolean, messages integer, last_sender text)
language sql stable security definer set search_path = public as $$
  select r.id, r.request_no, r.stage, u.title, r.near, r.created_at, r.owner_stage, r.owner_id is not null,
    (select count(*)::int from public.shared_request_messages m where m.request_id = r.id),
    (select m.sender from public.shared_request_messages m where m.request_id = r.id order by m.created_at desc limit 1)
  from public.shared_requests r left join public.shared_units u on u.id = r.unit_id
  where auth.uid() is not null and (r.customer_id = auth.uid() or (public.my_phone() is not null and r.phone = public.my_phone()))
  order by r.created_at desc limit 50
$$;
revoke execute on function public.my_shared_requests_v2() from public, anon;
grant execute on function public.my_shared_requests_v2() to authenticated;

-- 5) No answer in 24 hours: one reminder to the owner and a heads-up to the team.
create or replace function public.run_shared_reminders()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select q.id, q.request_no, q.owner_id from public.shared_requests q
    where q.owner_id is not null and q.owner_stage is null and q.owner_reminded_at is null
      and q.stage not in ('cancelled','left','moved_in') and q.created_at < now() - interval '24 hours'
    order by q.created_at limit 200
  loop
    update public.shared_requests set owner_reminded_at = now() where id = r.id;
    perform public.notify_user(r.owner_id, 'new_request', 'فيه طلب على سكنك مستني ردك', 'H-' || lpad(r.request_no::text, 6, '0'), r.id, '/my-listings?shared=requests');
    perform public.notify_team('admin', 'صاحب سكن مارّدش على طلب من 24 ساعة', 'H-' || lpad(r.request_no::text, 6, '0'), r.id, '/admin?tab=shared_requests');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.run_shared_reminders() from public, anon, authenticated;
grant execute on function public.run_shared_reminders() to service_role;

-- Same as release 53, plus run_shared_reminders.
create or replace function public.run_scheduled_jobs()
returns jsonb language plpgsql security definer set search_path = public as $$
declare job text; failed text[] := '{}';
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  foreach job in array array['run_lead_transfers', 'run_subscription_expiry', 'run_service_subscriptions', 'run_listing_expiry',
                              'run_service_offers', 'run_referrals', 'run_reminders', 'run_stale_listings', 'run_app_metrics_cleanup',
                              'run_shared_reminders'] loop
    begin
      execute format('select public.%I()', job);
    exception when others then
      failed := failed || job;
      perform public.log_app_error('server', left(job || ': ' || sqlerrm, 500), '', 'pg_cron run_scheduled_jobs', '');
    end;
  end loop;
  return jsonb_build_object('failed', to_jsonb(failed));
end $$;
revoke execute on function public.run_scheduled_jobs() from public, anon, authenticated;
grant execute on function public.run_scheduled_jobs() to service_role;

commit;
