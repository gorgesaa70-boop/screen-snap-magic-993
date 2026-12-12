-- Release 73 (apply after release 72): shared housing phase 4 — matching listings alert tenants, «مميز» listings.
begin;

-- Shared housing phase 4 (release 73):
-- 1) A matching listing reaches the tenant: when a listing is published, people who asked for housing without a
--    specific listing (last 60 days, still open) and fit it — same gender, budget covers the price, and «قريب من»
--    matches the listing's area / near or wasn't given — get ONE alert for it (site notification, or WhatsApp from
--    Value Aqar without an account). People waiting on a full listing hear when a place frees up.
--    Never the same listing twice, at most 3 alerts a week per phone, at most 200 people per listing.
-- 2) A featured listing («مميز»): Value Aqar's team marks a listing featured until a date (free for now, priced
--    later); it's shown first with a badge and its owner is told. Owners can't set it themselves.
-- Re-runnable. After release 72.

-- 1) Featured until.
alter table public.shared_units add column if not exists featured_until timestamptz;

-- Same guard as release 72, plus: only the team sets «مميز».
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
    new.featured_until := null;
    if new.free_places is null then new.free_places := new.total_places; end if;
    return new;
  end if;
  new.owner_id := old.owner_id;
  new.review_status := old.review_status; new.reject_reason := old.reject_reason;
  new.owner_phone := old.owner_phone;
  new.featured_until := old.featured_until;
  if (new.title, new.kind, new.gender, new.area, new.near, new.address, new.description, new.monthly_price, new.total_places, new.photos, new.deposit, new.includes)
     is distinct from (old.title, old.kind, old.gender, old.area, old.near, old.address, old.description, old.monthly_price, old.total_places, old.photos, old.deposit, old.includes) then
    new.review_status := 'pending'; new.reject_reason := null;
  end if;
  return new;
end $$;

-- What visitors see: same as release 69, plus «مميز» — featured listings first.
drop function if exists public.shared_units_public();
create function public.shared_units_public()
returns table (id uuid, title text, kind text, gender text, area text, near text, description text, monthly_price numeric,
  total_places integer, free_places integer, photos text[], featured boolean)
language sql stable security definer set search_path = public as $$
  select u.id, u.title, u.kind, u.gender, u.area, u.near, u.description, u.monthly_price, u.total_places,
    coalesce(u.free_places, greatest(u.total_places - (select count(*)::int from public.shared_residents r where r.unit_id = u.id and r.left_on is null), 0)),
    u.photos, coalesce(u.featured_until > now(), false)
  from public.shared_units u where u.is_active and u.review_status = 'approved'
  order by coalesce(u.featured_until > now(), false) desc, u.created_at desc limit 200
$$;
revoke execute on function public.shared_units_public() from public;
grant execute on function public.shared_units_public() to anon, authenticated;

-- 2) Alerts sent, so nobody hears about the same listing twice.
create table if not exists public.shared_alerts (
  request_id uuid not null references public.shared_requests(id) on delete cascade,
  unit_id uuid not null references public.shared_units(id) on delete cascade,
  kind text not null check (kind in ('match', 'freed')),
  phone text not null,
  created_at timestamptz not null default now(),
  primary key (request_id, unit_id, kind)
);
create index if not exists shared_alerts_phone on public.shared_alerts (phone, created_at desc);
alter table public.shared_alerts enable row level security;
revoke all on public.shared_alerts from anon, authenticated;

create or replace function public.shared_send_alerts(_u public.shared_units, _kind text)
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; cust uuid; title text; msg text; place text;
  url text := '/shared-housing/' || _u.id;
begin
  place := case _u.kind when 'apartment' then 'شقة' when 'room' then 'أوضة' when 'bed' then 'سرير' else 'سكن' end
    || case _u.gender when 'men' then ' لرجالة' when 'women' then ' لسيدات' else '' end
    || case when coalesce(_u.area, '') <> '' then ' في ' || _u.area else '' end
    || ' بـ ' || trim(to_char(_u.monthly_price, 'FM999,999,999')) || ' ج.م في الشهر';
  for r in
    select distinct on (public.normalize_phone(q.phone)) q.*, public.normalize_phone(q.phone) p
    from public.shared_requests q
    where q.stage in ('new', 'contacted')
      and not exists (select 1 from public.shared_alerts a where a.request_id = q.id and a.unit_id = _u.id and a.kind = _kind)
      and (
        (_kind = 'freed' and q.unit_id = _u.id)
        or (_kind = 'match' and q.unit_id is null and q.created_at > now() - interval '60 days'
            and (q.gender is null or q.gender = _u.gender)
            and (q.budget is null or q.budget >= _u.monthly_price)
            and (coalesce(btrim(q.near), '') = ''
                 or concat_ws(' ', _u.area, _u.near, _u.title) ilike '%' || btrim(q.near) || '%'
                 or btrim(q.near) ilike '%' || nullif(btrim(coalesce(_u.near, '')), '') || '%'
                 or btrim(q.near) ilike '%' || nullif(btrim(coalesce(_u.area, '')), '') || '%'))
      )
    order by public.normalize_phone(q.phone), q.created_at desc
    limit 200
  loop
    continue when r.p is null or r.p = '';
    -- At most 3 alerts a week per phone.
    continue when (select count(*) from public.shared_alerts a where a.phone = r.p and a.created_at > now() - interval '7 days') >= 3;
    cust := coalesce(r.customer_id, public.phone_user_id(r.phone));
    continue when cust is not null and cust = _u.owner_id;
    if _kind = 'freed' then
      title := 'فضي مكان في السكن اللي سجلت عليه';
      msg := left(_u.title || ' — ' || place || '. احجز من valueaqar.com' || url, 500);
    else
      title := 'فيه سكن مناسب ليك على فاليو عقار';
      msg := left(place || ' — ' || _u.title || '. شوفه وابعت طلبك من valueaqar.com' || url, 500);
    end if;
    if cust is not null then
      perform public.notify_user(cust, 'request_status', title, msg, _u.id, url);
    else
      insert into public.wa_outbox (kind, phone, title, message) values ('customer', r.p, title, msg);
    end if;
    insert into public.shared_alerts (request_id, unit_id, kind, phone) values (r.id, _u.id, _kind, r.p) on conflict do nothing;
    -- They know the service is open now: «بلّغ المسجلين» skips them.
    insert into public.shared_open_notified (phone) values (r.p) on conflict do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.shared_send_alerts(public.shared_units, text) from public, anon, authenticated;

-- When it happens: a listing goes live (published, or back on), a full listing frees a place, «مميز» is set.
-- Never blocks the change itself: a failure is logged and the listing still saves.
create or replace function public.shared_units_alerts()
returns trigger language plpgsql security definer set search_path = public as $$
declare live boolean := new.is_active and new.review_status = 'approved';
  was_live boolean := tg_op = 'UPDATE' and old.is_active and old.review_status = 'approved';
  free_now int := coalesce(new.free_places, 1);
begin
  begin
    if live and not was_live then
      perform public.shared_send_alerts(new, 'match');
    end if;
    if live and tg_op = 'UPDATE' and coalesce(old.free_places, 1) = 0 and free_now > 0 then
      perform public.shared_send_alerts(new, 'freed');
    end if;
    if new.owner_id is not null and new.featured_until > now()
       and (tg_op = 'INSERT' or old.featured_until is null or old.featured_until <= now()) then
      perform public.notify_user(new.owner_id, 'request_status', 'إعلان السكن بتاعك بقى مميز ⭐',
        new.title || ' — بيظهر الأول في صفحة السكن لحد ' || to_char(new.featured_until at time zone 'Africa/Cairo', 'YYYY-MM-DD'), new.id, '/my-listings');
    end if;
  exception when others then
    perform public.log_app_error('server', left('shared_units_alerts: ' || sqlerrm, 500), '', 'trigger shared_units_alerts', '');
  end;
  return null;
end $$;
revoke execute on function public.shared_units_alerts() from public, anon, authenticated;
drop trigger if exists shared_units_alerts on public.shared_units;
create trigger shared_units_alerts after insert or update on public.shared_units for each row execute function public.shared_units_alerts();

commit;
