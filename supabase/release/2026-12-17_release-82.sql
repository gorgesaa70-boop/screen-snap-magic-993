-- فاليو عقار — إصدار 82: توثيق الحسابات (علامة «موثّق ✓» بالمستندات بدل الباقة). إضافة بس، ينفع يتشغل تاني. قبل الـ Publish.
--   20261217100000_account-verification.sql

begin;
-- Account verification (release 82): «موثّق ✓» comes from documents the account uploads and Value Aqar reviews,
-- no longer from a paid plan.
-- * account_verifications: one row per submission. A person (individual broker) sends the national ID number, both
--   sides of the ID and a selfie holding it; a company / office / developer sends the commercial register number,
--   the tax card number, both files, and both sides of the responsible person's ID. Owner accounts are not part of
--   this phase.
-- * Files live in the private bucket verification-docs under <user id>/…; only the uploader and staff holding
--   «التوثيق» can open them. Visitors never see the numbers or the files, only brokers.verified_at.
-- * The account owner submits; staff decide through review_account_verification() / revoke_account_verification().
--   brokers.verified_at changes only through them (or the service role). A name change by the account clears it.
-- * The plans' «علامة متحقق» perk is switched off: the badge now means documents were checked.
-- * Notifications: the review team hears about every new request; the account hears the decision (site + WhatsApp).
-- Additive only; re-runnable. After release 81 (also fine before it).

-- 1) The public mark on the account.
alter table public.brokers add column if not exists verified_at timestamptz;
grant select (verified_at) on public.brokers to anon, authenticated;
create index if not exists brokers_verified_idx on public.brokers (verified_at) where verified_at is not null;

-- 2) Submissions.
create table if not exists public.account_verifications (
  id uuid primary key default gen_random_uuid(),
  broker_id uuid not null references public.brokers(id) on delete cascade,
  kind text not null check (kind in ('individual', 'company')),
  legal_name text not null check (char_length(legal_name) between 2 and 160),
  national_id text check (national_id is null or national_id ~ '^[0-9]{14}$'),
  cr_number text check (cr_number is null or char_length(cr_number) between 1 and 40),
  tax_number text check (tax_number is null or char_length(tax_number) between 1 and 40),
  files jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revoked')),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by uuid,
  reviewed_at timestamptz,
  submitted_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists account_verifications_broker on public.account_verifications (broker_id, created_at desc);
create index if not exists account_verifications_status on public.account_verifications (status, created_at desc);
-- At most one request waiting per account.
create unique index if not exists account_verifications_one_pending on public.account_verifications (broker_id) where status = 'pending';

alter table public.account_verifications enable row level security;
revoke all on public.account_verifications from anon;
revoke update, delete on public.account_verifications from authenticated;
grant select, insert on public.account_verifications to authenticated;
grant all on public.account_verifications to service_role;

drop policy if exists "owner reads own verification" on public.account_verifications;
create policy "owner reads own verification" on public.account_verifications for select to authenticated
  using (exists (select 1 from public.brokers b where b.id = broker_id and b.user_id = auth.uid()) or public.staff_can('verification', 'view'));
drop policy if exists "owner submits verification" on public.account_verifications;
create policy "owner submits verification" on public.account_verifications for insert to authenticated
  with check (exists (select 1 from public.brokers b where b.id = broker_id and b.user_id = auth.uid() and b.is_active
    and b.account_type in ('individual', 'office', 'company', 'developer')));

-- What a submission must hold; the decision fields always start empty.
create or replace function public.account_verifications_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare b public.brokers; need text[]; k text; p text;
begin
  select * into b from public.brokers where id = new.broker_id;
  if b.id is null then raise exception 'الحساب مش موجود' using errcode = 'P0001'; end if;
  if b.verified_at is not null then raise exception 'حسابك موثّق بالفعل' using errcode = 'P0001'; end if;
  new.kind := case when b.account_type = 'individual' then 'individual' else 'company' end;
  new.status := 'pending'; new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
  new.submitted_by := auth.uid(); new.created_at := now(); new.updated_at := now();
  new.legal_name := btrim(new.legal_name);
  new.national_id := nullif(btrim(new.national_id), '');
  new.cr_number := nullif(btrim(new.cr_number), '');
  new.tax_number := nullif(btrim(new.tax_number), '');
  if new.kind = 'individual' then
    if new.national_id is null then raise exception 'اكتب الرقم القومي (14 رقم)' using errcode = 'P0001'; end if;
    new.cr_number := null; new.tax_number := null;
    need := array['id_front', 'id_back', 'selfie'];
  else
    if new.cr_number is null or new.tax_number is null then raise exception 'اكتب رقم السجل التجاري ورقم البطاقة الضريبية' using errcode = 'P0001'; end if;
    need := array['cr', 'tax', 'id_front', 'id_back'];
  end if;
  if jsonb_typeof(new.files) is distinct from 'object' then raise exception 'الملفات ناقصة' using errcode = 'P0001'; end if;
  -- Only the expected files, each one the submitter's own upload.
  new.files := (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(new.files) e where e.key = any(need));
  foreach k in array need loop
    p := new.files ->> k;
    if p is null or p not like coalesce(auth.uid()::text, '-') || '/%' or char_length(p) > 300 then
      raise exception 'ارفع كل المستندات المطلوبة' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.account_verifications_guard() from public, anon, authenticated;
drop trigger if exists account_verifications_guard on public.account_verifications;
create trigger account_verifications_guard before insert on public.account_verifications
  for each row execute function public.account_verifications_guard();

-- 3) Private files.
insert into storage.buckets (id, name, public) values ('verification-docs', 'verification-docs', false) on conflict (id) do nothing;
drop policy if exists "uploader adds verification files" on storage.objects;
create policy "uploader adds verification files" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "uploader and review team read verification files" on storage.objects;
create policy "uploader and review team read verification files" on storage.objects for select to authenticated
  using (bucket_id = 'verification-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.staff_can('verification', 'view')));

-- 4) brokers.verified_at moves only through the review functions; a name change by the account clears it.
create or replace function public.brokers_verified_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare trusted boolean := coalesce(current_setting('va.verify', true), '') = '1' or coalesce(auth.role(), '') = 'service_role';
begin
  if tg_op = 'INSERT' then
    if not trusted then new.verified_at := null; end if;
    return new;
  end if;
  if not trusted then new.verified_at := old.verified_at; end if;
  if old.verified_at is not null and new.verified_at is not null and new.name is distinct from old.name
     and not trusted and not public.staff_can('brokers', 'edit') then
    new.verified_at := null;
    update public.account_verifications set status = 'revoked', review_note = 'اتغيّر اسم الحساب بعد التوثيق', updated_at = now()
      where broker_id = new.id and status = 'approved';
    perform public.notify_user(new.user_id, 'verification', 'اتشالت علامة «موثّق»',
      'غيّرت اسم الحساب، فلازم نراجع المستندات تاني. ابعت طلب توثيق جديد من لوحتك.', new.id, '/dashboard?tab=verify');
  end if;
  return new;
end $$;
revoke execute on function public.brokers_verified_guard() from public, anon, authenticated;
drop trigger if exists brokers_verified_guard on public.brokers;
create trigger brokers_verified_guard before insert or update on public.brokers
  for each row execute function public.brokers_verified_guard();

-- 5) Decisions.
create or replace function public.review_account_verification(_id uuid, _approve boolean, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v public.account_verifications; b public.brokers; note text := nullif(btrim(coalesce(_note, '')), '');
begin
  if not public.staff_can('verification', 'edit') then raise exception 'مش مسموحلك تراجع التوثيق' using errcode = '42501'; end if;
  select * into v from public.account_verifications where id = _id for update;
  if v.id is null then raise exception 'الطلب مش موجود' using errcode = 'P0001'; end if;
  if v.status <> 'pending' then raise exception 'الطلب ده اتراجع قبل كده' using errcode = 'P0001'; end if;
  if not _approve and note is null then raise exception 'اكتب سبب الرفض' using errcode = 'P0001'; end if;
  select * into b from public.brokers where id = v.broker_id;
  update public.account_verifications
    set status = case when _approve then 'approved' else 'rejected' end, review_note = left(note, 500),
        reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where id = _id;
  if _approve then
    perform set_config('va.verify', '1', true);
    update public.brokers set verified_at = now() where id = v.broker_id;
    perform set_config('va.verify', '', true);
    perform public.notify_user(b.user_id, 'verification', 'حسابك اتوثّق ✓',
      'علامة «موثّق» ظهرت على اسمك وعلى كل إعلاناتك، وحسابك بقى بيظهر قبل غير الموثّقين.', b.id, '/dashboard?tab=verify');
  else
    perform public.notify_user(b.user_id, 'verification', 'طلب التوثيق محتاج تعديل',
      left(note, 300), b.id, '/dashboard?tab=verify');
  end if;
end $$;
revoke execute on function public.review_account_verification(uuid, boolean, text) from public, anon;
grant execute on function public.review_account_verification(uuid, boolean, text) to authenticated;

create or replace function public.revoke_account_verification(_broker uuid, _note text)
returns void language plpgsql security definer set search_path = public as $$
declare b public.brokers; note text := nullif(btrim(coalesce(_note, '')), '');
begin
  if not public.staff_can('verification', 'edit') then raise exception 'مش مسموحلك تسحب التوثيق' using errcode = '42501'; end if;
  if note is null then raise exception 'اكتب سبب سحب التوثيق' using errcode = 'P0001'; end if;
  select * into b from public.brokers where id = _broker;
  if b.verified_at is null then raise exception 'الحساب مش موثّق' using errcode = 'P0001'; end if;
  perform set_config('va.verify', '1', true);
  update public.brokers set verified_at = null where id = _broker;
  perform set_config('va.verify', '', true);
  update public.account_verifications set status = 'revoked', review_note = left(note, 500), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
    where broker_id = _broker and status = 'approved';
  perform public.notify_user(b.user_id, 'verification', 'اتشالت علامة «موثّق» من حسابك', left(note, 300), b.id, '/dashboard?tab=verify');
end $$;
revoke execute on function public.revoke_account_verification(uuid, text) from public, anon;
grant execute on function public.revoke_account_verification(uuid, text) to authenticated;

-- Every decision is in «سجل التدقيق» (who, when, what changed); the account's verified_at change is logged on brokers.
drop trigger if exists zz_audit on public.account_verifications;
create trigger zz_audit after insert or update or delete on public.account_verifications for each row execute function public.audit_row();

-- 6) Notifications: a new type for the decisions (WhatsApp copies go out without opting in), and the review team
-- hears about each new request. NOT VALID: rows already there are never re-checked.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('saved_search_match','new_inquiry','new_request','broker_reply','request_status','admin','new_message','smart','verification')) not valid;

-- notify_team: same as release 70, plus verification links go only to staff holding «التوثيق».
create or replace function public.notify_team(_type text, _title text, _msg text, _related uuid, _url text)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, type, title, message, related_id, related_url)
  select distinct r.user_id, _type, _title, coalesce(_msg, ''), _related, _url
  from public.user_roles r left join public.staff_permissions p on p.user_id = r.user_id
  where r.user_id is distinct from auth.uid()
    and (r.role::text = 'admin' or (r.role::text = 'staff' and (
      case
        when _url like '/leads/%' then p.perms ->> 'leads' in ('view', 'edit')
          and (p.perms ->> 'leads_scope' = 'all' or exists (select 1 from public.leads l where l.id = _related and l.assigned_staff_id = r.user_id))
        when _url like '%tab=wa_inbox%' then p.perms ->> 'wa_inbox' in ('view', 'edit')
        when _url like '/compounds/%' then p.perms ->> 'compounds' in ('view', 'edit')
        when _url like '%tab=shared\_%' then p.perms ->> 'shared' in ('view', 'edit')
        when _url like '%tab=verify%' then p.perms ->> 'verification' in ('view', 'edit')
        else exists (select 1 from jsonb_each_text(coalesce(p.perms, '{}'::jsonb)) e where e.key <> 'leads_scope' and e.value in ('view', 'edit'))
      end)))
$$;
revoke execute on function public.notify_team(text, text, text, uuid, text) from public, anon, authenticated;

create or replace function public.notify_on_account_verification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_team('admin', 'طلب توثيق جديد',
    new.legal_name || ' — ' || case new.kind when 'individual' then 'وسيط فرد' else 'شركة' end, new.id, '/admin?tab=verify');
  return new;
end $$;
revoke execute on function public.notify_on_account_verification() from public, anon, authenticated;
drop trigger if exists account_verifications_notify on public.account_verifications;
create trigger account_verifications_notify after insert on public.account_verifications
  for each row execute function public.notify_on_account_verification();

-- 7) The plans' badge perk is off; the badge is earned with documents now.
update public.plans set verified_badge = false where verified_badge;
update public.brokers set plan_badge = false where plan_badge;

commit;
