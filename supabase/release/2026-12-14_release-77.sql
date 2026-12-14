-- فاليو عقار — إصدار 77: مين يستلم الرسايل (توزيع رسايل المطور على فريقه: حساب واحد / مع بعض / بالدور). إضافة بس، ينفع يتشغل تاني. بعد 76.
--   20261214200000_message-routing.sql

begin;
-- Who receives a company's messages (release 77).
-- A developer (or any company account) decides, per compound / mall / project or for everything else,
-- which of its team accounts receive the customer messages that reach the company:
--   one    → one account gets everything;
--   all    → several accounts see it, the first one who takes it keeps it;
--   rotate → several accounts, one after the other.
-- Covers requests from the site (leads, and the platform chat attached to them) and WhatsApp chats the bot
-- hands to the company (VA / VC / VP codes, mall units). The customer always sees the company's name only.
-- The account holder and company managers keep seeing and hearing about everything, as before.
-- Inactive or removed accounts are skipped; with nobody left the message stays with the company as today.

-- 1) The rules.
create table if not exists public.message_routes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.brokers(id) on delete cascade,
  scope_kind text not null check (scope_kind in ('all', 'compound', 'mall', 'project')),
  scope_id uuid,
  mode text not null default 'one' check (mode in ('one', 'all', 'rotate')),
  member_ids uuid[] not null check (cardinality(member_ids) between 1 and 30),
  last_member_id uuid,
  last_routed_at timestamptz,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint message_routes_scope check ((scope_kind = 'all') = (scope_id is null))
);
create unique index if not exists message_routes_one_per_scope
  on public.message_routes (company_id, scope_kind, coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.message_routes enable row level security;
revoke all on public.message_routes from anon, authenticated;
grant select, delete on public.message_routes to authenticated;
grant insert (company_id, scope_kind, scope_id, mode, member_ids) on public.message_routes to authenticated;
grant update (mode, member_ids) on public.message_routes to authenticated;
grant all on public.message_routes to service_role;

-- Who may set a company's rules: the admin (or staff allowed to edit accounts), the account holder, company managers.
create or replace function public.can_route_company(_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_can('brokers', 'edit')
    or (_company is not null and _company = public.current_broker_id() and public.current_member_role() in ('owner', 'manager'))
$$;
revoke execute on function public.can_route_company(uuid) from public, anon;
grant execute on function public.can_route_company(uuid) to authenticated;

drop policy if exists "routes read" on public.message_routes;
drop policy if exists "routes add" on public.message_routes;
drop policy if exists "routes change" on public.message_routes;
drop policy if exists "routes remove" on public.message_routes;
create policy "routes read" on public.message_routes for select to authenticated using (public.can_route_company(company_id));
create policy "routes add" on public.message_routes for insert to authenticated with check (public.can_route_company(company_id));
create policy "routes change" on public.message_routes for update to authenticated
  using (public.can_route_company(company_id)) with check (public.can_route_company(company_id));
create policy "routes remove" on public.message_routes for delete to authenticated using (public.can_route_company(company_id));

-- Accounts must be the company's own team, a place must be the company's own, "one" means exactly one account.
create or replace function public.message_routes_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.company_id := old.company_id; new.scope_kind := old.scope_kind; new.scope_id := old.scope_id; new.created_at := old.created_at;
    if new.member_ids is distinct from old.member_ids and not (new.last_member_id = any(new.member_ids)) then
      new.last_member_id := null;
    end if;
  end if;
  -- Same order, no repeats.
  select coalesce(array_agg(x order by o), '{}') into new.member_ids
  from (select x, min(o) o from unnest(new.member_ids) with ordinality t(x, o) where x is not null group by x) s;
  if cardinality(new.member_ids) = 0 then
    raise exception 'اختار حساب واحد على الأقل' using errcode = '23514';
  end if;
  if new.mode = 'one' and cardinality(new.member_ids) <> 1 then
    raise exception '«حساب واحد» يعني تختار حساب واحد بس' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(new.member_ids) x
             where not exists (select 1 from public.company_members m where m.id = x and m.company_id = new.company_id)) then
    raise exception 'الحساب ده مش من فريق الشركة' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' and new.scope_kind <> 'all' and not (
       (new.scope_kind = 'compound' and (exists (select 1 from public.compounds c where c.id = new.scope_id and c.developer_id = new.company_id)
                                         or exists (select 1 from public.properties p where p.compound_id = new.scope_id and p.broker_id = new.company_id)))
    or (new.scope_kind = 'mall' and (exists (select 1 from public.malls m where m.id = new.scope_id and m.developer_id = new.company_id)
                                     or exists (select 1 from public.properties p where p.mall_id = new.scope_id and p.broker_id = new.company_id)))
    or (new.scope_kind = 'project' and exists (select 1 from public.projects pr where pr.id = new.scope_id and pr.developer_id = new.company_id))) then
    raise exception 'المكان ده مش تابع للحساب' using errcode = '23514';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.message_routes_guard() from public, anon, authenticated;
drop trigger if exists message_routes_guard on public.message_routes;
create trigger message_routes_guard before insert or update on public.message_routes
  for each row execute function public.message_routes_guard();

-- 2) Pick who gets the next message: the place's own rule, else the company's rule for everything else.
--    member = one account; pool = several accounts that all see it until one takes it. Both null = the company as today.
create or replace function public.route_pick(_company uuid, _kind text, _id uuid, out member uuid, out pool uuid[])
language plpgsql security definer set search_path = public as $$
declare r public.message_routes%rowtype; act uuid[]; n int; i int;
begin
  if _company is null then return; end if;
  for r in
    select * from public.message_routes
    where company_id = _company and ((_kind <> 'all' and scope_kind = _kind and scope_id = _id) or scope_kind = 'all')
    order by (scope_kind = 'all')
    for update
  loop
    select array_agg(x order by o) into act
    from unnest(r.member_ids) with ordinality t(x, o)
    join public.company_members m on m.id = t.x and m.company_id = _company and m.is_active;
    n := coalesce(cardinality(act), 0);
    continue when n = 0;
    if r.mode = 'one' or n = 1 then
      member := act[1];
    elsif r.mode = 'all' then
      pool := act;
    else
      i := coalesce(array_position(act, r.last_member_id), 0);
      member := act[i % n + 1];
    end if;
    update public.message_routes set last_member_id = coalesce(member, last_member_id), last_routed_at = now() where id = r.id;
    return;
  end loop;
end $$;
revoke execute on function public.route_pick(uuid, text, uuid) from public, anon, authenticated;

-- Tell the chosen account(s).
create or replace function public.notify_route(_member uuid, _pool uuid[], _type text, _title text, _msg text, _related uuid, _url text)
returns void language plpgsql security definer set search_path = public as $$
declare x uuid; uid uuid;
begin
  for x in select unnest(case when _member is not null then array[_member] else coalesce(_pool, '{}') end) loop
    uid := public.member_user_id(x);
    if uid is not null and uid is distinct from auth.uid() then
      perform public.notify_user(uid, _type, _title, _msg, _related, _url);
    end if;
  end loop;
end $$;
revoke execute on function public.notify_route(uuid, uuid[], text, text, text, uuid, text) from public, anon, authenticated;

-- What a property belongs to: its mall, its compound, or nothing.
create or replace function public.property_route_scope(_property uuid, out kind text, out id uuid)
language sql stable security definer set search_path = public as $$
  select case when p.category = 'mall' and p.mall_id is not null then 'mall' when p.compound_id is not null then 'compound' else 'all' end,
         case when p.category = 'mall' and p.mall_id is not null then p.mall_id else p.compound_id end
  from public.properties p where p.id = _property
$$;
revoke execute on function public.property_route_scope(uuid) from public, anon, authenticated;

-- 3) Requests from the site. route_pool = accounts that may take a request nobody holds yet.
alter table public.leads add column if not exists route_pool uuid[];

create or replace function public.leads_v_route_member()
returns trigger language plpgsql security definer set search_path = public as $$
declare k text; sid uuid; pick record;
begin
  if tg_op = 'UPDATE' and new.route_pool is distinct from old.route_pool
     and not (public.has_role(auth.uid(), 'admin') or coalesce(auth.role(), '') = 'service_role') then
    new.route_pool := old.route_pool;
  end if;
  if new.assigned_member_id is not null or new.assigned_broker_id is null then
    new.route_pool := null;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.assigned_broker_id is not distinct from old.assigned_broker_id then return new; end if;
  -- Newly with a company and nobody on it: route inside the company.
  new.route_pool := null;
  if new.compound_id is not null then k := 'compound'; sid := new.compound_id;
  elsif new.project_id is not null then k := 'project'; sid := new.project_id;
  elsif new.property_id is not null then select s.kind, s.id into k, sid from public.property_route_scope(new.property_id) s;
  end if;
  select * into pick from public.route_pick(new.assigned_broker_id, coalesce(k, 'all'), sid);
  new.assigned_member_id := pick.member;
  new.route_pool := pick.pool;
  return new;
end $$;
revoke execute on function public.leads_v_route_member() from public, anon, authenticated;
drop trigger if exists leads_v_route_member on public.leads;
create trigger leads_v_route_member before insert or update on public.leads
  for each row execute function public.leads_v_route_member();

-- The company owner and managers already hear about every request (notify_on_lead); the chosen accounts hear here.
-- (A later change of assigned_member_id is told by notify_on_lead.)
create or replace function public.leads_route_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare ttl text := public.lead_title(new); msg text; url text := '/leads/' || new.id;
begin
  msg := 'VA-' || lpad(new.lead_no::text, 6, '0') || ' — ' || new.name || coalesce(' — ' || new.property_type, '') || coalesce(' — ' || new.area, '');
  if tg_op = 'INSERT' and new.assigned_member_id is not null then
    perform public.notify_route(new.assigned_member_id, null, 'new_request', 'اتحوّل لك: ' || ttl, msg, new.id, url);
  end if;
  if new.route_pool is not null and (tg_op = 'INSERT' or new.route_pool is distinct from old.route_pool) then
    perform public.notify_route(null, new.route_pool, 'new_request', 'طلب جديد مستني حد يستلمه: ' || ttl, msg || ' — أول واحد يستلمه بيبقى معاه.', new.id, url);
  end if;
  return null;
end $$;
revoke execute on function public.leads_route_notify() from public, anon, authenticated;
drop trigger if exists leads_route_notify on public.leads;
create trigger leads_route_notify after insert or update of route_pool on public.leads
  for each row execute function public.leads_route_notify();

-- Accounts in the pool see the request until someone takes it.
drop policy if exists "route pool reads waiting leads" on public.leads;
create policy "route pool reads waiting leads" on public.leads for select to authenticated
  using (route_pool is not null and assigned_member_id is null and assigned_broker_id = public.current_broker_id()
         and public.my_member_id() = any(route_pool));

-- «استلم الطلب»: the first account of the pool who takes it keeps it.
create or replace function public.claim_routed_lead(_lead uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_member_id(); ok boolean;
begin
  if me is null then raise exception 'not allowed' using errcode = '42501'; end if;
  perform set_config('va.referral_insert', '1', true);
  update public.leads set assigned_member_id = me
  where id = _lead and assigned_member_id is null and route_pool is not null and me = any(route_pool)
    and assigned_broker_id = public.current_broker_id()
  returning true into ok;
  perform set_config('va.referral_insert', '', true);
  if ok is null then raise exception 'الطلب ده استلمه حد تاني' using errcode = 'P0001'; end if;
  return true;
end $$;
revoke execute on function public.claim_routed_lead(uuid) from public, anon;
grant execute on function public.claim_routed_lead(uuid) to authenticated;

-- 4) WhatsApp chats handed to a company.
alter table public.wa_conversations add column if not exists owner_member_id uuid references public.company_members(id) on delete set null;
alter table public.wa_conversations add column if not exists owner_pool uuid[];

-- Same person again for the same company while that account is active; otherwise a new pick.
create or replace function public.wa_route_member(_phone text, _company uuid, _kind text, _id uuid, out member uuid, out pool uuid[])
language plpgsql security definer set search_path = public as $$
begin
  select c.owner_member_id into member from public.wa_conversations c
  join public.company_members m on m.id = c.owner_member_id and m.is_active and m.company_id = _company
  where c.phone = _phone and c.owner_broker_id = _company;
  if member is not null then return; end if;
  select p.member, p.pool into member, pool from public.route_pick(_company, coalesce(_kind, 'all'), _id) p;
end $$;
revoke execute on function public.wa_route_member(text, uuid, text, uuid) from public, anon, authenticated;

-- A listing's owner: its broker, or for a mall unit without one, the mall's developer (as in release 49) + routing.
create or replace function public.wa_assign_owner(_phone text, _property uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare b uuid; code bigint; title text; who text; k text; sid uuid; r record; ttl text; msg text;
begin
  select coalesce(br.id, md.id), p.listing_no, p.title into b, code, title
  from public.properties p
  left join public.brokers br on br.id = p.broker_id and br.is_active and br.suspended_at is null
  left join public.malls m on m.id = p.mall_id and p.category = 'mall'
  left join public.brokers md on md.id = m.developer_id and md.is_active and md.suspended_at is null
  where p.id = _property and p.review_status = 'approved';
  if b is null then return null; end if;
  select coalesce(c.name, 'عميل') into who from public.wa_conversations c where c.phone = _phone;
  if not found then return null; end if;
  select s.kind, s.id into k, sid from public.property_route_scope(_property) s;
  select * into r from public.wa_route_member(_phone, b, k, sid);
  update public.wa_conversations set owner_broker_id = b, owner_property_id = _property, owner_unit_kind = null, owner_unit_id = null,
    owner_member_id = r.member, owner_pool = r.pool,
    owner_assigned_at = now(), owner_replied_at = null, owner_alerted_at = null, owner_unread = 1
  where phone = _phone;
  update public.wa_messages set broker_id = b where phone = _phone and broker_id is null and created_at > now() - interval '1 hour';
  ttl := 'عميل بيسأل على إعلانك على الواتساب';
  msg := who || ' سأل على ' || coalesce('VA-' || code, title, 'إعلانك') || ' — رد عليه من «محادثات الواتساب».';
  perform public.notify_company(b, 'new_message', ttl, msg, null, '/dashboard?tab=wa');
  perform public.notify_route(r.member, r.pool, 'new_message', case when r.member is not null then 'محادثة واتساب اتحوّلت لك' else ttl end, msg, null, '/dashboard?tab=wa');
  return b;
end $$;
revoke execute on function public.wa_assign_owner(text, uuid) from public, anon, authenticated;
grant execute on function public.wa_assign_owner(text, uuid) to service_role;

-- A project unit (VP-n) → the project's developer, a compound unit (VC-n) → the compound's developer (release 49) + routing.
create or replace function public.wa_assign_unit(_phone text, _kind text, _no bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare b uuid; uid uuid; what text; who text; sid uuid; r record; ttl text; msg text;
begin
  if _kind = 'project' then
    select pr.developer_id, u.id, 'VP-' || u.unit_no || ' (' || u.unit_type || ' في ' || pr.name || ')', pr.id into b, uid, what, sid
    from public.project_units u join public.projects pr on pr.id = u.project_id and pr.review_status = 'approved'
    join public.brokers d on d.id = pr.developer_id and d.is_active and d.suspended_at is null
    where u.unit_no = _no;
  elsif _kind = 'compound' then
    select c.developer_id, u.id, 'VC-' || u.unit_no || ' (' || u.unit_type || ' في ' || c.name || ')', c.id into b, uid, what, sid
    from public.compound_units u join public.compounds c on c.id = u.compound_id and c.is_active
    join public.brokers d on d.id = c.developer_id and d.is_active and d.suspended_at is null
    where u.unit_no = _no;
  end if;
  if b is null then return null; end if;
  select coalesce(c.name, 'عميل') into who from public.wa_conversations c where c.phone = _phone;
  if not found then return null; end if;
  select * into r from public.wa_route_member(_phone, b, _kind, sid);
  update public.wa_conversations set owner_broker_id = b, owner_property_id = null, owner_unit_kind = _kind, owner_unit_id = uid,
    owner_member_id = r.member, owner_pool = r.pool,
    owner_assigned_at = now(), owner_replied_at = null, owner_alerted_at = null, owner_unread = 1
  where phone = _phone;
  update public.wa_messages set broker_id = b where phone = _phone and broker_id is null and created_at > now() - interval '1 hour';
  ttl := 'عميل بيسأل على وحدة عندك على الواتساب';
  msg := who || ' سأل على ' || what || ' — رد عليه من «محادثات الواتساب».';
  perform public.notify_company(b, 'new_message', ttl, msg, null, '/dashboard?tab=wa');
  perform public.notify_route(r.member, r.pool, 'new_message', case when r.member is not null then 'محادثة واتساب اتحوّلت لك' else ttl end, msg, null, '/dashboard?tab=wa');
  return b;
end $$;
revoke execute on function public.wa_assign_unit(text, text, bigint) from public, anon, authenticated;
grant execute on function public.wa_assign_unit(text, text, bigint) to service_role;

-- The team takes a chat back (release 49) — also clears who inside the company had it.
create or replace function public.wa_release_owner(_phone text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.staff_can('wa_inbox', 'edit') then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.wa_conversations set owner_broker_id = null, owner_property_id = null, owner_unit_kind = null, owner_unit_id = null,
    owner_member_id = null, owner_pool = null,
    owner_assigned_at = null, owner_replied_at = null, owner_alerted_at = null, owner_unread = 0
  where phone = _phone;
end $$;
revoke execute on function public.wa_release_owner(text) from public, anon;
grant execute on function public.wa_release_owner(text) to authenticated;

-- Inside the company: the holder and managers see every chat; other accounts the ones routed to them
-- (or waiting in their pool). Chats with no routing stay visible to the whole team, as before.
create or replace function public.wa_member_sees(_member uuid, _pool uuid[])
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.current_member_role() in ('owner', 'manager'), false)
    or (_member is null and _pool is null)
    or (_member is not null and _member = public.my_member_id())
    or (_member is null and public.my_member_id() = any(_pool))
$$;
revoke execute on function public.wa_member_sees(uuid, uuid[]) from public, anon;
grant execute on function public.wa_member_sees(uuid, uuid[]) to authenticated;

drop function if exists public.wa_owner_threads();
create or replace function public.wa_owner_threads()
returns table (id uuid, name text, phone_tail text, property_id uuid, property_code bigint, property_title text,
  last_message text, last_at timestamptz, unread integer, is_current boolean, can_reply boolean,
  member_id uuid, member_name text, waiting boolean)
language sql stable security definer set search_path = public as $$
  with me as (select public.current_broker_id() as b)
  select c.id, c.name, right(c.phone, 3),
    case when c.owner_broker_id = me.b then c.owner_property_id end,
    case when c.owner_broker_id = me.b then p.listing_no end,
    case when c.owner_broker_id = me.b then coalesce(p.title, un.label) end,
    m.body, m.created_at,
    case when c.owner_broker_id = me.b then c.owner_unread else 0 end,
    c.owner_broker_id = me.b,
    c.owner_broker_id = me.b and c.last_inbound_at > now() - interval '24 hours',
    case when c.owner_broker_id = me.b then c.owner_member_id end,
    case when c.owner_broker_id = me.b then cm.name end,
    c.owner_broker_id = me.b and c.owner_member_id is null and c.owner_pool is not null
  from me
  join public.wa_conversations c on me.b is not null
  join lateral (select x.body, x.created_at from public.wa_messages x where x.phone = c.phone and x.broker_id = me.b
    order by x.created_at desc limit 1) m on true
  left join public.properties p on p.id = c.owner_property_id
  left join public.company_members cm on cm.id = c.owner_member_id
  left join lateral (
    select 'VP-' || u.unit_no || ' · ' || u.unit_type || ' — ' || pr.name as label
    from public.project_units u join public.projects pr on pr.id = u.project_id
    where c.owner_unit_kind = 'project' and u.id = c.owner_unit_id
    union all
    select 'VC-' || u.unit_no || ' · ' || u.unit_type || ' — ' || cp.name
    from public.compound_units u join public.compounds cp on cp.id = u.compound_id
    where c.owner_unit_kind = 'compound' and u.id = c.owner_unit_id
    limit 1) un on true
  where c.owner_broker_id is distinct from me.b or public.wa_member_sees(c.owner_member_id, c.owner_pool)
  order by m.created_at desc
  limit 200
$$;
revoke execute on function public.wa_owner_threads() from public, anon;
grant execute on function public.wa_owner_threads() to authenticated;

create or replace function public.wa_owner_messages(_id uuid)
returns table (id uuid, direction text, sender text, body text, status text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_broker_id(); c public.wa_conversations%rowtype;
begin
  if me is null then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into c from public.wa_conversations x where x.id = _id;
  if c.phone is null then return; end if;
  if c.owner_broker_id = me then
    if not public.wa_member_sees(c.owner_member_id, c.owner_pool) then return; end if;
    update public.wa_conversations set owner_unread = 0 where phone = c.phone;
  end if;
  return query select m.id, m.direction, m.sender, m.body, m.status, m.created_at
    from public.wa_messages m where m.phone = c.phone and m.broker_id = me order by m.created_at desc limit 200;
end $$;
revoke execute on function public.wa_owner_messages(uuid) from public, anon;
grant execute on function public.wa_owner_messages(uuid) to authenticated;

-- Before a reply: may this account answer? An account of the pool takes the chat with its first reply.
create or replace function public.wa_owner_take(_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_broker_id(); mm uuid := public.my_member_id(); c public.wa_conversations%rowtype;
begin
  if me is null then return false; end if;
  select * into c from public.wa_conversations x where x.id = _id;
  if c.owner_broker_id is distinct from me or not public.wa_member_sees(c.owner_member_id, c.owner_pool) then return false; end if;
  if c.owner_member_id is null and c.owner_pool is not null and mm = any(c.owner_pool) then
    update public.wa_conversations set owner_member_id = mm, owner_pool = null where id = _id and owner_member_id is null;
  end if;
  return true;
end $$;
revoke execute on function public.wa_owner_take(uuid) from public, anon;
grant execute on function public.wa_owner_take(uuid) to authenticated;

-- The holder or a manager hands a chat to an account of the team (null = back to the whole team).
create or replace function public.wa_owner_assign(_id uuid, _member uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_broker_id(); uid uuid; who text;
begin
  if me is null or public.current_member_role() not in ('owner', 'manager') then raise exception 'not allowed' using errcode = '42501'; end if;
  if _member is not null and not exists (select 1 from public.company_members m where m.id = _member and m.company_id = me and m.is_active) then
    raise exception 'الحساب ده مش من فريقك' using errcode = '23514';
  end if;
  update public.wa_conversations set owner_member_id = _member, owner_pool = null where id = _id and owner_broker_id = me
  returning coalesce(name, 'عميل') into who;
  if who is null then raise exception 'المحادثة دي مش معاك دلوقتي' using errcode = 'P0001'; end if;
  if _member is not null then
    perform public.notify_route(_member, null, 'new_message', 'محادثة واتساب اتحوّلت لك', who || ' — رد عليه من «محادثات الواتساب».', null, '/dashboard?tab=wa');
  end if;
end $$;
revoke execute on function public.wa_owner_assign(uuid, uuid) from public, anon;
grant execute on function public.wa_owner_assign(uuid, uuid) to authenticated;

-- 5) The admin audit log covers the new table, like the others.
drop trigger if exists zz_audit on public.message_routes;
-- (only real changes of the rule: the turn counter moves with every message and is not logged)
create trigger zz_audit after insert or update of mode, member_ids or delete on public.message_routes for each row execute function public.audit_row();

commit;
