-- فاليو عقار — إصدار 59: اختيار مين ليدزه تروح VALUNIVO، حساب حساب (مطورين ووسطاء وملاك).
-- * بداله القاعدة الثابتة في إصدار 58. نقطة البداية زي النهارده: الوسطاء متوقفين، المطورين والملاك شغّالين.
-- * الأدمن بيغيّر من لوحة الإدارة ← الإعدادات ← الربط مع VALUNIVO ← «مين ليدزه تروح VALUNIVO؟».
-- إضافة بس، ينفع يتشغل تاني. بعد إصدار 58. محتاج Publish للقايمة.
--   20261209100000_valunivo-per-account.sql

begin;
-- Release 59: the admin picks, per developer / broker / owner account, whose leads and WhatsApp chats go to VALUNIVO.
-- Replaces release 58's fixed rule (individual/office brokers skipped). Starting point = the same as today:
-- individual/office brokers off (unless admin-owned), developers and owners on. New accounts: same by type.

alter table public.brokers add column if not exists valunivo_sync boolean;
update public.brokers
  set valunivo_sync = not (account_type in ('individual', 'office') and not coalesce(public.has_role(user_id, 'admin'), false))
  where valunivo_sync is null;
alter table public.brokers alter column valunivo_sync set not null;

-- Only an admin (or the server) chooses; anyone else gets the default by type on sign-up and can't change it.
create or replace function public.brokers_valunivo_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare boss boolean := public.has_role(auth.uid(), 'admin') or coalesce(auth.role(), '') = 'service_role';
begin
  if tg_op = 'INSERT' then
    if new.valunivo_sync is null or not boss then
      new.valunivo_sync := new.account_type not in ('individual', 'office');
    end if;
  elsif new.valunivo_sync is distinct from old.valunivo_sync and not boss then
    new.valunivo_sync := old.valunivo_sync;
  end if;
  return new;
end $$;
drop trigger if exists brokers_valunivo_guard on public.brokers;
create trigger brokers_valunivo_guard before insert or update on public.brokers for each row execute function public.brokers_valunivo_guard();

-- The account a lead belongs to: the listing's broker, else the project's / compound's developer.
create or replace function public.valunivo_lead_account(l public.leads)
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.broker_id from public.properties p where p.id = l.property_id),
    (select pr.developer_id from public.projects pr
      where pr.id = coalesce(l.project_id, (select pu.project_id from public.project_units pu where pu.id = l.project_unit_id))),
    (select c.developer_id from public.compounds c
      where c.id = coalesce(l.compound_id, (select cu.compound_id from public.compound_units cu where cu.id = l.compound_unit_id))))
$$;
revoke execute on function public.valunivo_lead_account(public.leads) from public, anon, authenticated;

create or replace function public.leads_to_valunivo()
returns trigger language plpgsql security definer set search_path = public as $$
declare acc uuid;
begin
  if not new.valunivo_sync then return null; end if;
  if not exists (select 1 from public.valunivo_config where id = 1 and active and key is not null) then return null; end if;
  if (to_jsonb(new) ->> 'via_broker_id') is not null then return null; end if;   -- sent to a broker from his own page
  acc := public.valunivo_lead_account(new);
  if acc is not null and not coalesce((select b.valunivo_sync from public.brokers b where b.id = acc), true) then
    return null;                                                                 -- the admin kept this account's leads with it
  end if;
  perform public.valunivo_post('lead', new.id, new.name, public.valunivo_lead_payload(new));
  return null;
exception when others then
  perform public.log_app_error('server', left('leads_to_valunivo: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.leads_to_valunivo() from public, anon, authenticated;

create or replace function public.wa_to_valunivo()
returns trigger language plpgsql security definer set search_path = public as $$
declare conv public.wa_conversations; acc uuid;
begin
  if new.sender = 'owner' or coalesce(trim(new.body), '') = '' then return null; end if;
  if not exists (select 1 from public.valunivo_config where id = 1 and active and key is not null) then return null; end if;
  select * into conv from public.wa_conversations where phone = new.phone;
  acc := (to_jsonb(conv) ->> 'owner_broker_id')::uuid;
  if acc is not null and not coalesce((select b.valunivo_sync from public.brokers b where b.id = acc), false) then
    return null;                                                                 -- a chat with a listing owner the admin kept apart
  end if;
  perform public.valunivo_post('wa', new.id, coalesce(conv.name, '+' || new.phone), jsonb_build_object('type', 'INSERT', 'table', 'wa_messages', 'schema', 'public',
    'record', jsonb_strip_nulls(jsonb_build_object('id', new.id, 'phone', new.phone, 'name', conv.name, 'direction', new.direction,
      'sender', new.sender, 'body', new.body, 'wa_message_id', new.wa_message_id, 'created_at', new.created_at))));
  return null;
exception when others then
  perform public.log_app_error('server', left('wa_to_valunivo: ' || sqlerrm, 500), '', 'valunivo', '');
  return null;
end $$;
revoke execute on function public.wa_to_valunivo() from public, anon, authenticated;

-- Admin box: every account with its listings count and its choice.
create or replace function public.valunivo_accounts()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x.listings desc, x.name) from (
    select b.id, b.name, b.account_type as type, b.valunivo_sync as sync, b.is_active as active,
      (select count(*) from public.properties p where p.broker_id = b.id)
        + (select count(*) from public.projects pr where pr.developer_id = b.id)
        + (select count(*) from public.compounds c where c.developer_id = b.id) as listings
    from public.brokers b where b.deleted_at is null and not b.is_demo) x), '[]'::jsonb);
end $$;
revoke execute on function public.valunivo_accounts() from public, anon;
grant execute on function public.valunivo_accounts() to authenticated;

create or replace function public.valunivo_set_accounts(_ids uuid[], _on boolean)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.brokers set valunivo_sync = _on where id = any(_ids) and valunivo_sync is distinct from _on;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.valunivo_set_accounts(uuid[], boolean) from public, anon;
grant execute on function public.valunivo_set_accounts(uuid[], boolean) to authenticated;

commit;
