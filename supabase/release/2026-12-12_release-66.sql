-- Release 66 (2026-12-12): VAIE phase 3 — buying intent on leads (score + reasons + confidence), alerts, funnel, VALUNIVO.
-- Apply AFTER release 65, BEFORE Publish. One transaction.
begin;
-- VAIE phase 3: buying intent on leads (release 66).
-- A lead (someone who asked to be contacted) gets a 0–100 intent score from what the same visitor did on the site
-- (came back to the unit, saved, compared, stayed long, looked at photos…), with the reasons written out and a
-- confidence. Browsing alone never creates a lead or a contact: the score only exists on leads.
-- Computed when the lead arrives (so VALUNIVO gets it), refreshed every 10 minutes for two weeks,
-- and the team is told once when it reaches 75. Switch: app_settings.vaie_intent.

alter table public.app_settings add column if not exists vaie_intent boolean not null default true;

alter table public.leads
  add column if not exists device text,
  add column if not exists intent_score smallint,
  add column if not exists intent_confidence text,
  add column if not exists intent_reasons jsonb not null default '[]'::jsonb,
  add column if not exists intent_at timestamptz,
  add column if not exists intent_notified_at timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'leads_device_format') then
    alter table public.leads add constraint leads_device_format check (device is null or device ~ '^[A-Za-z0-9_-]{8,64}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_intent_range') then
    alter table public.leads add constraint leads_intent_range check (intent_score is null or intent_score between 0 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_intent_confidence') then
    alter table public.leads add constraint leads_intent_confidence check (intent_confidence is null or intent_confidence in ('low','medium','high'));
  end if;
end $$;
create index if not exists leads_device_idx on public.leads (device) where device is not null;

-- The score itself. _targets = the unit / listing / compound / project the lead is about (may be empty).
create or replace function public.vaie_intent_for(_device text, _user uuid, _targets uuid[], _at timestamptz default now())
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  n int; days int; tviews int; tdwell int; tphotos int; tvideo int; tsave int; osave int; cmp int; shr int; srch int; ocontact int;
  score numeric := 30; r jsonb := '[]'::jsonb; pts numeric;
  reasons text[] := '{}'; weights numeric[] := '{}';
begin
  if _device is null and _user is null then return null; end if;
  if _user is not null and exists (select 1 from public.vaie_optouts o where o.user_id = _user) then return null; end if;
  create temp table if not exists vaie_ie (event text, item_id uuid, value jsonb, created_at timestamptz) on commit drop;
  delete from vaie_ie where true;
  insert into vaie_ie
    select e.event, e.item_id, e.value, e.created_at from public.user_events e
    where ((_device is not null and e.device = _device) or (_user is not null and e.user_id = _user))
      and e.created_at > _at - interval '30 days' and e.created_at <= _at + interval '14 days';
  select count(*), count(distinct (created_at at time zone 'Africa/Cairo')::date) into n, days from vaie_ie;
  if n = 0 then return null; end if;
  _targets := coalesce(array_remove(_targets, null), '{}');
  select count(*) filter (where event = 'view' and item_id = any(_targets)),
         coalesce(sum((value ->> 's')::int) filter (where event = 'dwell' and item_id = any(_targets)), 0),
         coalesce(sum((value ->> 'n')::int) filter (where event = 'photos' and item_id = any(_targets)), 0),
         count(*) filter (where event = 'video' and item_id = any(_targets)),
         count(*) filter (where event = 'save' and item_id = any(_targets)),
         count(distinct item_id) filter (where event = 'save' and not (item_id = any(_targets))),
         count(*) filter (where event = 'compare'),
         count(*) filter (where event = 'share'),
         count(*) filter (where event = 'search'),
         count(distinct item_id) filter (where event = 'contact' and not (item_id = any(_targets)))
    into tviews, tdwell, tphotos, tvideo, tsave, osave, cmp, shr, srch, ocontact from vaie_ie;

  if tviews >= 2 then pts := least(25, 10 * (tviews - 1)); score := score + pts; reasons := reasons || format('رجع للعقار ده %s مرات', tviews); weights := weights || pts; end if;
  if tdwell >= 60 then pts := least(15, tdwell / 20.0); score := score + pts; reasons := reasons || format('قعد %s دقيقة على العقار', greatest(1, round(tdwell / 60.0))); weights := weights || pts; end if;
  if tsave > 0 then score := score + 15; reasons := reasons || 'حفظ العقار في المفضلة'::text; weights := weights || 15::numeric; end if;
  if cmp > 0 then score := score + 12; reasons := reasons || 'قارن بين عقارات'::text; weights := weights || 12::numeric; end if;
  if days >= 3 then score := score + 10; reasons := reasons || format('دخل الموقع في %s أيام مختلفة', days); weights := weights || 10::numeric;
  elsif days = 2 then score := score + 5; reasons := reasons || 'دخل الموقع في يومين مختلفين'::text; weights := weights || 5::numeric; end if;
  if osave > 0 then score := score + 6; reasons := reasons || format('حفظ %s عقار تاني', osave); weights := weights || 6::numeric; end if;
  if ocontact > 0 then score := score + 6; reasons := reasons || format('تواصل على %s عقار تاني كمان', ocontact); weights := weights || 6::numeric; end if;
  if srch >= 3 then score := score + 6; reasons := reasons || format('دوّر %s مرات', srch); weights := weights || 6::numeric; end if;
  if tphotos >= 5 then score := score + 5; reasons := reasons || 'قلّب في صور العقار'::text; weights := weights || 5::numeric; end if;
  if tvideo > 0 then score := score + 5; reasons := reasons || 'شاف فيديو العقار'::text; weights := weights || 5::numeric; end if;
  if shr > 0 then score := score + 5; reasons := reasons || 'شارك عقار'::text; weights := weights || 5::numeric; end if;

  select coalesce(jsonb_agg(x.t order by x.w desc, x.o), '[]'::jsonb) into r
    from unnest(reasons, weights) with ordinality x(t, w, o);
  return jsonb_build_object('score', least(100, round(score))::int,
    'confidence', case when n < 5 then 'low' when n < 20 then 'medium' else 'high' end,
    'reasons', r, 'events', n);
end $$;
revoke execute on function public.vaie_intent_for(text, uuid, uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.vaie_intent_for(text, uuid, uuid[], timestamptz) to service_role;

create or replace function public.vaie_lead_targets(l public.leads)
returns uuid[] language sql immutable set search_path = public as $$
  select array_remove(array[l.property_id, l.compound_unit_id, l.project_unit_id, l.compound_id, l.project_id, l.opportunity_id], null)
$$;

-- New lead: the device id the site sent (header x-va-device, or the column) is kept, bad ones dropped; the score is worked out right away.
-- Nobody can write the intent columns from the browser; on update they keep their values unless the engine writes.
create or replace function public.leads_vaie_intent()
returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb;
begin
  if tg_op = 'UPDATE' then
    if coalesce(current_setting('vaie.write', true), '') <> 'on' then
      new.device := old.device; new.intent_score := old.intent_score; new.intent_confidence := old.intent_confidence;
      new.intent_reasons := old.intent_reasons; new.intent_at := old.intent_at; new.intent_notified_at := old.intent_notified_at;
    end if;
    return new;
  end if;
  -- The site sends its device id in a header (x-va-device), so an older site or a missing release never breaks a lead.
  if new.device is null then
    begin new.device := nullif(current_setting('request.headers', true)::json ->> 'x-va-device', '');
    exception when others then new.device := null; end;
  end if;
  if new.device is not null and new.device !~ '^[A-Za-z0-9_-]{8,64}$' then new.device := null; end if;
  new.intent_score := null; new.intent_confidence := null; new.intent_reasons := '[]'::jsonb; new.intent_at := null; new.intent_notified_at := null;
  if coalesce((select vaie_intent from public.app_settings limit 1), false) then
    begin
      j := public.vaie_intent_for(new.device, new.customer_id, public.vaie_lead_targets(new), now());
      if j is not null then
        new.intent_score := (j ->> 'score')::int; new.intent_confidence := j ->> 'confidence';
        new.intent_reasons := j -> 'reasons'; new.intent_at := now();
      end if;
    exception when others then
      perform public.log_app_error('server', left('leads_vaie_intent: ' || sqlerrm, 500), '', 'vaie', '');
    end;
  end if;
  return new;
end $$;
revoke execute on function public.leads_vaie_intent() from public, anon, authenticated;
drop trigger if exists leads_vaie_intent on public.leads;
create trigger leads_vaie_intent before insert or update on public.leads for each row execute function public.leads_vaie_intent();

-- Every 10 minutes: leads of the last two weeks whose visitor did something new get a fresh score;
-- open leads that reach 75 tell the team (and the assigned broker) once.
create or replace function public.vaie_refresh_intent(_limit integer default 300)
returns integer language plpgsql security definer set search_path = public as $$
declare l public.leads; h record; j jsonb; n int := 0; uid uuid;
begin
  perform set_config('vaie.write', 'on', true);
  for l in
    select ld.* from public.leads ld
    where ld.created_at > now() - interval '14 days' and (ld.device is not null or ld.customer_id is not null)
      and ld.stage::text not in ('lost','won','sold','contracted')
      and exists (select 1 from public.user_events e
                  where ((ld.device is not null and e.device = ld.device) or (ld.customer_id is not null and e.user_id = ld.customer_id))
                    and e.created_at > coalesce(ld.intent_at, '-infinity'))
    order by ld.created_at desc limit greatest(_limit, 1)
  loop
    j := public.vaie_intent_for(l.device, l.customer_id, public.vaie_lead_targets(l), l.created_at);
    if j is null then continue; end if;
    update public.leads set intent_score = (j ->> 'score')::int, intent_confidence = j ->> 'confidence',
      intent_reasons = j -> 'reasons', intent_at = now() where id = l.id;
    n := n + 1;
  end loop;
  for h in
    select ld.id, ld.name, ld.lead_no, ld.intent_score, ld.assigned_broker_id from public.leads ld
    where ld.intent_score >= 75 and ld.intent_notified_at is null and ld.created_at > now() - interval '14 days'
      and ld.stage::text not in ('lost','won','sold','contracted')
  loop
    perform public.notify_team('admin', 'عميل نيته عالية', format('%s (VA-%s) — نية %s/100', h.name, lpad(h.lead_no::text, 6, '0'), h.intent_score), h.id, '/leads/' || h.id);
    select b.user_id into uid from public.brokers b where b.id = h.assigned_broker_id;
    if uid is not null and not exists (select 1 from public.user_roles r where r.user_id = uid and r.role::text in ('admin','staff')) then
      insert into public.notifications (user_id, type, title, message, related_id, related_url)
      values (uid, 'admin', 'عميل نيته عالية', format('%s (VA-%s) — نية %s/100', h.name, lpad(h.lead_no::text, 6, '0'), h.intent_score), h.id, '/leads/' || h.id);
    end if;
    update public.leads set intent_notified_at = now() where id = h.id;
  end loop;
  return n;
end $$;
revoke execute on function public.vaie_refresh_intent(integer) from public, anon, authenticated;
grant execute on function public.vaie_refresh_intent(integer) to service_role;

-- Funnel: visitors → interested → leads → contacted → qualified → viewing → reservation → sale (current stage reached).
create or replace function public.vaie_funnel(_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(coalesce(_days, 30), 1), 365));
begin
  if not (public.has_role(auth.uid(), 'admin') or public.is_staff()) then raise exception 'للإدارة بس' using errcode = '42501'; end if;
  return (with st as (
      select case stage::text when 'new' then 0 when 'contacted' then 1 when 'qualified' then 2
               when 'visit_scheduled' then 3 when 'viewing' then 3 when 'visited' then 3 when 'negotiating' then 3
               when 'reserved' then 4 when 'contracted' then 5 when 'won' then 5 when 'sold' then 5 else 0 end rk,
             intent_score from public.leads where created_at >= since)
    select jsonb_build_object(
      'days', least(greatest(coalesce(_days, 30), 1), 365),
      'visitors', (select count(distinct device) from public.user_events where created_at >= since),
      'interested', (select count(*) from (select device from public.user_events where created_at >= since
                      group by device having count(*) filter (where event in ('save','compare','contact')) > 0
                        or max(case when event = 'dwell' then (value ->> 's')::int end) >= 60
                        or count(distinct item_id) filter (where event = 'view') >= 3) x),
      'leads', (select count(*) from st),
      'contacted', (select count(*) from st where rk >= 1),
      'qualified', (select count(*) from st where rk >= 2),
      'viewing', (select count(*) from st where rk >= 3),
      'reservation', (select count(*) from st where rk >= 4),
      'sale', (select count(*) from st where rk >= 5),
      'intent', jsonb_build_object(
        'high', (select count(*) from st where intent_score >= 75),
        'medium', (select count(*) from st where intent_score between 50 and 74),
        'low', (select count(*) from st where intent_score < 50),
        'none', (select count(*) from st where intent_score is null))));
end $$;
revoke execute on function public.vaie_funnel(integer) from public, anon;
grant execute on function public.vaie_funnel(integer) to authenticated;

-- vaie_run also refreshes intent (when its switch is on).
create or replace function public.vaie_run()
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; built int := 0; gone int := 0; pop int := 0; intent int := 0; run_id bigint; res jsonb;
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  select vaie_profiles, vaie_retention_days, vaie_ranking, vaie_intent into s from public.app_settings limit 1;
  insert into public.job_runs (job) values ('vaie_run') returning id into run_id;
  begin
    if coalesce(s.vaie_profiles, false) then built := public.vaie_refresh_profiles(500); end if;
    if coalesce(s.vaie_ranking, false) then pop := public.vaie_refresh_popular(); end if;
    if coalesce(s.vaie_intent, false) then intent := public.vaie_refresh_intent(300); end if;
    delete from public.user_events where id in (
      select id from public.user_events where created_at < now() - make_interval(days => coalesce(s.vaie_retention_days, 90)) limit 20000);
    get diagnostics gone = row_count;
    delete from public.user_interest_profiles where updated_at < now() - interval '180 days' and coalesce(last_event_at, updated_at) < now() - interval '180 days';
    delete from public.vaie_daily where day < (now() at time zone 'Africa/Cairo')::date - 400;
    res := jsonb_build_object('profiles', built, 'popular', pop, 'intent', intent, 'deleted_events', gone);
    update public.job_runs set finished_at = now(), result = res where id = run_id;
  exception when others then
    update public.job_runs set finished_at = now(), error = left(sqlerrm, 500) where id = run_id;
    perform public.log_app_error('server', left('vaie_run: ' || sqlerrm, 500), '', 'pg_cron vaie_run', '');
    res := jsonb_build_object('error', sqlerrm);
  end;
  delete from public.job_runs where job = 'vaie_run' and started_at < now() - interval '7 days';
  return res;
end $$;
revoke execute on function public.vaie_run() from public, anon, authenticated;
grant execute on function public.vaie_run() to service_role;

-- VALUNIVO gets the intent score with the lead (same payload as release 57, plus the intent line and field).
create or replace function public.valunivo_lead_payload(l public.leads)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare j jsonb := to_jsonb(l); parts text[] := '{}'; v text; proj_id uuid; proj_name text; unit_id uuid; unit_txt text;
begin
  parts := parts || case l.kind when 'inquiry' then 'استفسار' when 'request' then 'طلب عقار' when 'listing' then 'صاحب عقار عايز يعرض'
                                when 'investment' then 'طلب استثمار' else 'طلب' end;
  v := case j ->> 'purpose' when 'sale' then 'شراء' when 'rent' then 'إيجار' when 'summer' then 'مصيف' else null end;
  if v is not null then parts := parts || v; end if;
  if nullif(trim(j ->> 'property_type'), '') is not null then parts := parts || (j ->> 'property_type'); end if;
  if nullif(trim(j ->> 'area'), '') is not null then parts := parts || (j ->> 'area'); end if;
  if (j ->> 'size_m2') is not null then parts := parts || ((j ->> 'size_m2') || ' م²'); end if;
  if (j ->> 'budget') is not null then parts := parts || ('الميزانية ' || to_char((j ->> 'budget')::numeric, 'FM999,999,999,990') || ' ج.م'); end if;
  if (j ->> 'asking_price') is not null then parts := parts || ('السعر المطلوب ' || to_char((j ->> 'asking_price')::numeric, 'FM999,999,999,990') || ' ج.م'); end if;
  if l.property_id is not null then
    select title into v from public.properties where id = l.property_id;
    if v is not null then parts := parts || ('العقار: ' || v); end if;
  end if;
  if (j ->> 'project_id') is not null then
    proj_id := (j ->> 'project_id')::uuid;
    select name into proj_name from public.projects where id = proj_id;
    if (j ->> 'project_unit_id') is not null then
      unit_id := (j ->> 'project_unit_id')::uuid;
      select coalesce(nullif(code, ''), unit_type) into unit_txt from public.project_units where id = unit_id;
    end if;
  elsif (j ->> 'compound_id') is not null then
    proj_id := (j ->> 'compound_id')::uuid;
    select name into proj_name from public.compounds where id = proj_id;
    if (j ->> 'compound_unit_id') is not null then
      unit_id := (j ->> 'compound_unit_id')::uuid;
      select coalesce(nullif(code, ''), unit_type) into unit_txt from public.compound_units where id = unit_id;
    end if;
  end if;
  if proj_name is not null then parts := parts || ('المشروع: ' || proj_name); end if;
  if unit_txt is not null then parts := parts || ('الوحدة: ' || unit_txt); end if;
  if (j ->> 'opportunity_id') is not null then
    select title into v from public.investment_opportunities where id = (j ->> 'opportunity_id')::uuid;
    if v is not null then parts := parts || ('الفرصة: ' || v); end if;
  end if;
  if nullif(trim(j ->> 'source_note'), '') is not null then parts := parts || (j ->> 'source_note'); end if;
  if nullif(trim(l.details), '') is not null then parts := parts || trim(l.details); end if;
  -- release 66: the visitor's buying intent, with its reasons
  if l.intent_score is not null then
    parts := parts || ('نية الشراء ' || l.intent_score || '/100' || case l.intent_confidence when 'high' then ' (ثقة عالية)' when 'medium' then ' (ثقة متوسطة)' else ' (ثقة قليلة)' end
      || coalesce(': ' || nullif((select string_agg(x, '، ') from (select jsonb_array_elements_text(l.intent_reasons) x limit 4) t), ''), ''));
  end if;
  return jsonb_build_object('type', 'INSERT', 'table', 'leads', 'schema', 'public', 'record', jsonb_strip_nulls(jsonb_build_object(
    'id', l.id, 'name', l.name, 'phone', l.phone, 'kind', l.kind,
    'details', left(array_to_string(parts, ' — '), 1900),
    'property_id', l.property_id, 'project_id', proj_id, 'project_name', proj_name,
    'unit_id', case when l.property_id is null then unit_id end,
    'intent_score', l.intent_score)));
exception when others then
  -- a column this function reads was changed: still send the basics
  return jsonb_build_object('type', 'INSERT', 'table', 'leads', 'schema', 'public', 'record',
    jsonb_strip_nulls(jsonb_build_object('id', l.id, 'name', l.name, 'phone', l.phone, 'details', l.details, 'property_id', l.property_id)));
end $$;
revoke execute on function public.valunivo_lead_payload(public.leads) from public, anon, authenticated;
grant execute on function public.valunivo_lead_payload(public.leads) to service_role;
commit;
