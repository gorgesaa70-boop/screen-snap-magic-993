-- فاليو عقار — إصدار 81: مسح النسخة المكشوفة من وصف «العميل المثالي». بعد الـ Publish بس.
--   20261216110000_drop-public-ideal-customer.sql

begin;
-- Removes the publicly readable copy of «وصف العميل المثالي» (release 81).
-- Only after the site is published with the code that reads app_private_settings (release 80).
-- Stops without changing anything if the text was not copied first. Re-runnable.

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'app_settings' and column_name = 'ideal_customer') then
    if not exists (select 1 from public.app_private_settings where id = 1 and ideal_customer <> '') then
      raise exception 'شغّل إصدار 80 الأول: الوصف لسه ماتنقلش';
    end if;
    alter table public.app_settings drop column ideal_customer;
  end if;
end $$;

commit;
