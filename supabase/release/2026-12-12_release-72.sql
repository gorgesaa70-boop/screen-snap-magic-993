-- Release 72 (apply after release 71): shared housing phase 3 — listing page, deposit and what's included, «بلّغ المسجلين».
begin;

-- Shared housing phase 3 (release 72): a page for every listing, the deposit and what the rent includes, and
-- «بلّغ المسجلين» — one message to the people who signed up while the service was «قريبًا».
-- Re-runnable. After release 71.

-- 1) The deposit and what the monthly rent covers.
alter table public.shared_units add column if not exists deposit numeric;
alter table public.shared_units add column if not exists includes text[] not null default '{}';
do $$ begin
  alter table public.shared_units add constraint shared_units_deposit_check check (deposit is null or deposit >= 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.shared_units add constraint shared_units_includes_check
    check (includes <@ array['electricity','water','gas','internet','furniture','appliances','cleaning']::text[]);
exception when duplicate_object then null; end $$;

-- 2) Same guard as release 69: editing the deposit or what's included also goes back to review.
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
  new.owner_id := old.owner_id;
  new.review_status := old.review_status; new.reject_reason := old.reject_reason;
  new.owner_phone := old.owner_phone;
  if (new.title, new.kind, new.gender, new.area, new.near, new.address, new.description, new.monthly_price, new.total_places, new.photos, new.deposit, new.includes)
     is distinct from (old.title, old.kind, old.gender, old.area, old.near, old.address, old.description, old.monthly_price, old.total_places, old.photos, old.deposit, old.includes) then
    new.review_status := 'pending'; new.reject_reason := null;
  end if;
  return new;
end $$;

-- 3) One listing for its page: approved and active only, never the address or the owner's contacts.
create or replace function public.shared_unit_public(_id uuid)
returns table (id uuid, title text, kind text, gender text, area text, near text, description text, monthly_price numeric,
  total_places integer, free_places integer, photos text[], deposit numeric, includes text[], updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.title, u.kind, u.gender, u.area, u.near, u.description, u.monthly_price, u.total_places,
    coalesce(u.free_places, greatest(u.total_places - (select count(*)::int from public.shared_residents r where r.unit_id = u.id and r.left_on is null), 0)),
    u.photos, u.deposit, u.includes, u.updated_at
  from public.shared_units u where u.id = _id and u.is_active and u.review_status = 'approved'
$$;
revoke execute on function public.shared_unit_public(uuid) from public;
grant execute on function public.shared_unit_public(uuid) to anon, authenticated;

-- 4) «بلّغ المسجلين»: everyone who signed up without a listing — requests here, and the leads from before release 52
-- («سكن مشترك…») — gets ONE message per phone, ever (on the site if they have an account, otherwise WhatsApp from
-- Value Aqar). Housing owners among them are invited to list. _send = false only counts them.
create table if not exists public.shared_open_notified (
  phone text primary key,
  notified_at timestamptz not null default now()
);
alter table public.shared_open_notified enable row level security;
revoke all on public.shared_open_notified from anon, authenticated;

create or replace function public.shared_notify_signups(_send boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; cust uuid; title text; msg text;
begin
  if not public.staff_can('shared', 'edit') then raise exception 'غير مسموح' using errcode = '42501'; end if;
  if not exists (select 1 from public.shared_units where is_active and review_status = 'approved') then
    raise exception 'لسه مفيش إعلان سكن منشور، انشر إعلان الأول' using errcode = 'P0001';
  end if;
  for r in
    select distinct on (s.p) s.*
    from (
      select public.normalize_phone(q.phone) p, q.phone, q.who, q.customer_id, q.id, q.created_at
        from public.shared_requests q where q.unit_id is null and q.stage in ('new', 'contacted')
      union all
      select public.normalize_phone(l.phone), l.phone, 'worker', null::uuid, null::uuid, l.created_at
        from public.leads l where l.details like 'سكن مشترك%' and l.phone is not null
    ) s
    where s.p is not null and s.p <> '' and not exists (select 1 from public.shared_open_notified o where o.phone = s.p)
    order by s.p, s.created_at desc
  loop
    n := n + 1;
    continue when not _send;
    if r.who = 'owner' then
      title := 'تقدر تعرض سكنك دلوقتي على فاليو عقار';
      msg := 'السكن المشترك فتح. اعرض شقتك أو أوضة أو سرير للعمال والطلبة مجانًا من valueaqar.com/shared-housing';
    else
      title := 'السكن المشترك فتح على فاليو عقار';
      msg := 'فيه إعلانات سكن للعمال والطلبة في برج العرب دلوقتي. شوفها وابعت طلبك من valueaqar.com/shared-housing';
    end if;
    cust := coalesce(r.customer_id, public.phone_user_id(r.phone));
    if cust is not null then
      perform public.notify_user(cust, 'request_status', title, msg, r.id, '/shared-housing');
    else
      insert into public.wa_outbox (kind, phone, title, message) values ('customer', r.p, title, msg);
    end if;
    insert into public.shared_open_notified (phone) values (r.p) on conflict do nothing;
  end loop;
  return n;
end $$;
revoke execute on function public.shared_notify_signups(boolean) from public, anon;
grant execute on function public.shared_notify_signups(boolean) to authenticated;

commit;
