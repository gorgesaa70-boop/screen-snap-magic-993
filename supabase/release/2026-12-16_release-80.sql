-- فاليو عقار — إصدار 80: نسخ وصف «العميل المثالي» لجدول خاص السيرفر بس بيقراه. إضافة بس. قبل الـ Publish.
--   20261216100000_private-settings.sql

begin;
-- Private settings (release 80): «وصف العميل المثالي», which the AI scores new leads against, gets a table only the
-- server reads. app_settings is readable by every visitor (the public pages need its other settings).
-- * app_private_settings: one row, RLS on with no policies and no grants, so only the service role reaches it.
-- * The current text is copied over. The old column stays until release 81, so the published code keeps working.
-- Additive only; re-runnable. After release 78 (79 was never released).

create table if not exists public.app_private_settings (
  id integer primary key default 1 check (id = 1),
  ideal_customer text not null default ''
);
alter table public.app_private_settings enable row level security;
revoke all on public.app_private_settings from public, anon, authenticated;
grant all on public.app_private_settings to service_role;

insert into public.app_private_settings (id) values (1) on conflict (id) do nothing;

do $$
begin
  -- The column was added outside these migrations, so copy it only where it exists.
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'app_settings' and column_name = 'ideal_customer') then
    execute 'update public.app_private_settings p set ideal_customer = s.ideal_customer
             from public.app_settings s where p.id = 1 and s.id = 1 and p.ideal_customer = ''''';
  end if;
end $$;

commit;
