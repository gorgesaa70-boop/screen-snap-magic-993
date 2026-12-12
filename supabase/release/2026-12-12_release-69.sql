-- Release 69 (apply after release 68): shared housing — owners list their own place, Value Aqar reviews it.
begin;

-- Shared housing phase 1 (release 69): the platform only advertises. The housing owner lists their own place
-- (a whole apartment, a room, or a bed), Value Aqar reviews it before it shows, and the owner keeps the free
-- places up to date. Free for now (not counted against the owner's listing plan). Owners only: an account that
-- belongs to a broker, a company or a developer can't list. Each listing is for men only or women only.
-- Also: a request can't go to a listing for the other gender, 3 requests a day per phone, and «طلب سكن جديد»
-- reaches only the staff who hold the «السكن المشترك» section. Re-runnable.

-- 1) Listings: owner, review, free places set by the owner, and «شقة كاملة».
alter table public.shared_units add column if not exists owner_id uuid references auth.users(id) on delete set null;
alter table public.shared_units add column if not exists review_status text not null default 'approved';
alter table public.shared_units add column if not exists reject_reason text;
alter table public.shared_units add column if not exists free_places integer;
alter table public.shared_units drop constraint if exists shared_units_review_status_check;
alter table public.shared_units add constraint shared_units_review_status_check check (review_status in ('pending','approved','rejected'));
alter table public.shared_units drop constraint if exists shared_units_reject_reason_check;
alter table public.shared_units add constraint shared_units_reject_reason_check check (reject_reason is null or char_length(reject_reason) <= 300);
alter table public.shared_units drop constraint if exists shared_units_free_places_check;
alter table public.shared_units add constraint shared_units_free_places_check check (free_places is null or (free_places >= 0 and free_places <= total_places));
alter table public.shared_units drop constraint if exists shared_units_kind_check;
alter table public.shared_units add constraint shared_units_kind_check check (kind in ('apartment','room','bed','group'));
create index if not exists shared_units_owner on public.shared_units (owner_id) where owner_id is not null;
create index if not exists shared_units_review on public.shared_units (review_status, created_at desc);

-- Is this account a broker, a marketing/brokerage company or a developer? Those don't list shared housing.
create or replace function public.is_broker_account(_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select _user is not null and exists (select 1 from public.brokers b where b.user_id = _user)
$$;
revoke execute on function public.is_broker_account(uuid) from public, anon, authenticated;

-- 2) The owner's own listings.
drop policy if exists "owner adds shared listing" on public.shared_units;
create policy "owner adds shared listing" on public.shared_units for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "owner reads own shared listing" on public.shared_units;
create policy "owner reads own shared listing" on public.shared_units for select to authenticated
  using (owner_id = auth.uid());
drop policy if exists "owner edits own shared listing" on public.shared_units;
create policy "owner edits own shared listing" on public.shared_units for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "owner deletes own shared listing" on public.shared_units;
create policy "owner deletes own shared listing" on public.shared_units for delete to authenticated
  using (owner_id = auth.uid());

-- What an owner may and may not do. Staff with «السكن» edit can do anything (and add a listing for an owner).
create or replace function public.shared_units_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare staff boolean := public.staff_can('shared', 'edit'); n int;
begin
  new.updated_at := now();
  if new.free_places is not null and new.free_places > new.total_places then new.free_places := new.total_places; end if;
  if staff then
    if new.review_status <> 'rejected' then new.reject_reason := null; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if auth.uid() is null then raise exception 'سجّل دخول الأول' using errcode = '42501'; end if;
    if public.is_broker_account(auth.uid()) then
      raise exception 'السكن المشترك بيتعرض من صاحب السكن بس، مش من حسابات الوسطاء والشركات' using errcode = '42501';
    end if;
    select count(*) into n from public.shared_units where owner_id = auth.uid();
    if n >= 20 then raise exception 'وصلت لأقصى عدد إعلانات سكن (20)' using errcode = 'P0001'; end if;
    new.owner_id := auth.uid();
    new.review_status := 'pending'; new.reject_reason := null;
    new.owner_phone := coalesce(public.my_phone(), new.owner_phone);
    if new.free_places is null then new.free_places := new.total_places; end if;
    return new;
  end if;
  -- An owner's update: the listing stays theirs, and the review stays Value Aqar's.
  new.owner_id := old.owner_id;
  new.review_status := old.review_status; new.reject_reason := old.reject_reason;
  new.owner_phone := old.owner_phone;
  -- Changing what visitors read sends it back to review; free places and pausing don't.
  if (new.title, new.kind, new.gender, new.area, new.near, new.address, new.description, new.monthly_price, new.total_places, new.photos)
     is distinct from (old.title, old.kind, old.gender, old.area, old.near, old.address, old.description, old.monthly_price, old.total_places, old.photos) then
    new.review_status := 'pending'; new.reject_reason := null;
  end if;
  return new;
end $$;
revoke execute on function public.shared_units_guard() from public, anon, authenticated;
drop trigger if exists shared_units_guard on public.shared_units;
create trigger shared_units_guard before insert or update on public.shared_units for each row execute function public.shared_units_guard();

-- 3) Announcements: a listing to review goes to the shared-housing staff, and the owner hears the decision.
create or replace function public.notify_shared_unit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is null then return null; end if;
  if new.review_status = 'pending' and (tg_op = 'INSERT' or old.review_status is distinct from 'pending') then
    perform public.notify_team('admin', case when tg_op = 'INSERT' then 'إعلان سكن مشترك جديد للمراجعة' else 'إعلان سكن مشترك اتعدّل ومستني مراجعة' end,
      new.title, new.id, '/admin?tab=shared_units');
  elsif tg_op = 'UPDATE' and new.review_status is distinct from old.review_status and new.owner_id is distinct from auth.uid() then
    if new.review_status = 'approved' then
      perform public.notify_user(new.owner_id, 'request_status', 'إعلان السكن بتاعك اتنشر ✓', new.title, new.id, '/my-listings');
    elsif new.review_status = 'rejected' then
      perform public.notify_user(new.owner_id, 'request_status', 'إعلان السكن بتاعك محتاج تعديل', coalesce(new.reject_reason, new.title), new.id, '/my-listings');
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.notify_shared_unit() from public, anon, authenticated;
drop trigger if exists notify_shared_unit on public.shared_units;
create trigger notify_shared_unit after insert or update on public.shared_units for each row execute function public.notify_shared_unit();

-- notify_team: same as release 38, plus shared-housing links go only to staff holding «السكن المشترك».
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
        else exists (select 1 from jsonb_each_text(coalesce(p.perms, '{}'::jsonb)) e where e.key <> 'leads_scope' and e.value in ('view', 'edit'))
      end)))
$$;
revoke execute on function public.notify_team(text, text, text, uuid, text) from public, anon, authenticated;

-- 4) What visitors see: approved and active listings only. Free places: what the owner says, or for listings
-- Value Aqar runs itself, the places minus current residents. Same columns as release 52.
create or replace function public.shared_units_public()
returns table (id uuid, title text, kind text, gender text, area text, near text, description text, monthly_price numeric, total_places integer, free_places integer, photos text[])
language sql stable security definer set search_path = public as $$
  select u.id, u.title, u.kind, u.gender, u.area, u.near, u.description, u.monthly_price, u.total_places,
    coalesce(u.free_places, greatest(u.total_places - (select count(*)::int from public.shared_residents r where r.unit_id = u.id and r.left_on is null), 0)), u.photos
  from public.shared_units u where u.is_active and u.review_status = 'approved' order by u.created_at desc limit 200
$$;
revoke execute on function public.shared_units_public() from public;
grant execute on function public.shared_units_public() to anon, authenticated;

-- 5) Requests: same as release 52, plus a request follows the listing's gender, and at most 3 a day per phone.
create or replace function public.shared_requests_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare ug text; n int;
begin
  new.phone := coalesce(public.normalize_phone(new.phone), new.phone);
  if new.unit_id is not null and (tg_op = 'INSERT' or new.unit_id is distinct from old.unit_id) then
    select gender into ug from public.shared_units where id = new.unit_id;
    if ug is not null and new.gender is not null and new.gender <> ug then
      raise exception '%', case ug when 'men' then 'السكن ده للرجالة بس' else 'السكن ده للسيدات بس' end using errcode = '22023';
    end if;
    if tg_op = 'INSERT' and new.gender is null then new.gender := ug; end if;
  end if;
  if tg_op = 'INSERT' and not public.staff_can('shared', 'edit') then
    select count(*) into n from public.shared_requests where phone = new.phone and created_at > now() - interval '1 day';
    if n >= 3 then raise exception 'بعت طلبات كتير النهارده، جرّب بكرة أو كلّمنا' using errcode = 'P0001'; end if;
    new.stage := 'new'; new.admin_notes := null; new.customer_id := auth.uid();
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.shared_requests_guard() from public, anon, authenticated;

commit;
