-- فاليو عقار — إصدار 57: إشعارات الواتساب بتكلّم الموقع بس لما يكون فيه حاجة تتبعت، بدل كل دقيقة (~1,440 مرة في اليوم).
-- * بيقلّل استهلاك الاستضافة على Lovable حوالي 95%، والرسايل بتتبعت بنفس السرعة. مرة احتياطي كل ربع ساعة.
-- إضافة بس، ينفع يتشغل تاني. بعد إصدار 56. مش محتاج Publish.
--   20261203100000_wa-dispatch-gate.sql

begin;
-- The WhatsApp dispatch only calls the site when there is work (release 57).
-- Until now pg_cron called /api/public/notifications/whatsapp-dispatch every minute (~1,440 calls a day) even with
-- nothing to send, and every call counts as hosting usage. The site is now called only when something is waiting:
-- * a notification to copy on WhatsApp (whatsapp_status = 'pending'),
-- * a device push the database couldn't send right away (push_status = 'pending', last day),
-- * a message to someone without an account (wa_outbox pending),
-- * a lead from the last 30 minutes that the AI hasn't scored yet,
-- and in any case every 15 minutes, so older unscored leads and anything else the endpoint does still run.
-- The scheduled jobs themselves already run inside the database (value-aqar-jobs), so nothing is lost.
-- Additive only; re-runnable. After release 56.

-- _at is only for tests; the cron uses now().
create or replace function public.wa_dispatch_due(_at timestamptz default now())
returns boolean language plpgsql stable security definer set search_path = public as $$
declare due boolean := false;
begin
  if extract(minute from _at)::int % 15 = 0 then return true; end if;
  if exists (select 1 from public.notifications where whatsapp_status = 'pending') then return true; end if;
  if exists (select 1 from public.notifications where push_status = 'pending' and created_at > _at - interval '1 day') then
    return true;
  end if;
  if to_regclass('public.wa_outbox') is not null then
    execute 'select exists (select 1 from public.wa_outbox where status = ''pending'')' into due;
    if due then return true; end if;
  end if;
  -- Lead scoring columns were added outside the migrations; check before reading them.
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'leads' and column_name = 'ai_scored_at')
     and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'leads' and column_name = 'ai_score_attempts') then
    execute 'select exists (select 1 from public.leads where ai_scored_at is null and coalesce(ai_score_attempts, 0) < 3
                            and created_at > $1 - interval ''30 minutes'')' into due using _at;
    if due then return true; end if;
  end if;
  return false;
end $$;
revoke execute on function public.wa_dispatch_due(timestamptz) from public, anon, authenticated;
grant execute on function public.wa_dispatch_due(timestamptz) to service_role;

-- Same as release 44, plus the check above before calling the site.
create or replace function public.call_wa_dispatch()
returns void language plpgsql security definer set search_path = public as $$
declare site text; sec text;
begin
  if not public.wa_dispatch_due() then return; end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null or to_regclass('public.push_config') is null then return; end if;
  execute 'select site_url, secret from public.push_config where id = 1' into site, sec;
  if sec is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, params := ''{}''::jsonb, headers := $3, timeout_milliseconds := 20000)'
    using site || '/api/public/notifications/whatsapp-dispatch', '{}'::jsonb,
          jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', sec);
exception when others then
  perform public.log_app_error('server', left('call_wa_dispatch: ' || sqlerrm, 500), '', 'pg_cron call_wa_dispatch', '');
end $$;
revoke execute on function public.call_wa_dispatch() from public, anon, authenticated;
grant execute on function public.call_wa_dispatch() to service_role;

commit;
