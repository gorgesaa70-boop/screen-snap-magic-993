DROP POLICY IF EXISTS "app settings public read" ON public.app_settings;
CREATE POLICY "app settings public read" ON public.app_settings FOR SELECT TO anon, authenticated USING (id = 1);
REVOKE SELECT (ideal_customer, updated_by) ON public.app_settings FROM anon, authenticated;
REVOKE SELECT (last_backup_at) ON public.app_settings FROM anon;