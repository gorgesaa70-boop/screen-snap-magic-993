// Value Aqar Intelligence Engine, phase 3 (release 66): buying intent on leads, reasons, refresh, alerts, funnel, VALUNIVO.
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/vaie-intent.test.mjs
const U = { admin: "00000000-0000-0000-0000-00000000000a", staff: "00000000-0000-0000-0000-000000000007", broker: "00000000-0000-0000-0000-000000000005", cust: "00000000-0000-0000-0000-0000000000c1" };
const BRK = "b0000000-0000-0000-0000-000000000001";
const DEV = "devHOTHOTHOTHOTHOT01";
const COLD = "devCOLDCOLDCOLDCOLD2";
const KEY = "va_test_key_1234567890abcdef";

export default async function ({ as, sys, expectOk, expectErr, exec }) {
  await exec(`
    create schema net;
    create table net.posts (id bigserial primary key, url text, body jsonb, headers jsonb);
    create table net._http_response (id bigint primary key, status_code int, content text, error_msg text, timed_out boolean);
    create function net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer) returns bigint
      language sql as $$ insert into net.posts (url, body, headers) values (url, body, headers) returning id $$;
    grant usage on schema net to anon, authenticated, service_role;
  `);
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.staff}','201000000004'), ('${U.broker}','201000000002'), ('${U.cust}','201000000031')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.staff}','staff')`);
  await sys(`insert into public.staff_permissions (user_id, perms) values ('${U.staff}', '{"leads":"edit","leads_scope":"all"}')`);
  await sys(`insert into public.brokers (id, user_id, slug, name, phone, account_type, is_active) values ('${BRK}','${U.broker}','brk','وسيط','201000000002','company', true)`);
  const prop = async (t) => (await sys(`insert into public.properties (broker_id, title, price, type, area, status, review_status) values (null, '${t}', 2000000, 'شقة', 'الحي الأول', 'بيع', 'approved') returning id`))[0].id;
  const p1 = await prop("الشقة"), p2 = await prop("تانية"), p3 = await prop("تالتة");
  const ev = (dev, user, e, id, v, daysAgo = 0) => sys(`insert into public.user_events (device, user_id, event, item_kind, item_id, value, created_at)
    values ('${dev}', ${user ? `'${user}'` : "null"}, '${e}', '${id ? "property" : "search"}', ${id ? `'${id}'` : "null"}, '${JSON.stringify(v ?? {})}', now() - interval '${daysAgo} days' - interval '1 minute')`);

  // A keen visitor: came back to p1 on 3 days, stayed 4 minutes, saved it, compared, looked at 6 photos, searched 3 times.
  for (const d of [0, 2, 5]) await ev(DEV, null, "view", p1, null, d);
  await ev(DEV, null, "dwell", p1, { s: 240 }); await ev(DEV, null, "save", p1); await ev(DEV, null, "compare", p2);
  await ev(DEV, null, "photos", p1, { n: 6 }); for (let i = 0; i < 3; i++) await ev(DEV, null, "search", null, { type: "شقة", i });
  // A one-look visitor.
  await ev(COLD, null, "view", p3);
  await as(U.admin, `select public.valunivo_save(true, null, '${KEY}')`);

  console.log("\nVAIE intent: scoring when the lead arrives");
  await expectOk("a keen visitor's lead gets a high score, reasons and confidence", async () => {
    await as(null, `insert into public.leads (name, phone, kind, property_id, device) values ('مهتم','01011110001','inquiry','${p1}','${DEV}')`);
    return sys(`select intent_score, intent_confidence, intent_reasons, intent_at from public.leads where phone = '01011110001'`);
  }, (r) => r[0].intent_score >= 90 && r[0].intent_confidence === "medium" && r[0].intent_reasons[0] === "رجع للعقار ده 3 مرات"
    && r[0].intent_reasons.includes("حفظ العقار في المفضلة") && r[0].intent_reasons.includes("قارن بين عقارات") && r[0].intent_at);
  await expectOk("VALUNIVO gets the score and the reasons with the lead", () => sys(`select body from net.posts order by id desc limit 1`),
    (r) => r[0].body.record.intent_score >= 90 && /نية الشراء \d+\/100 \(ثقة متوسطة\): رجع للعقار ده 3 مرات/.test(r[0].body.record.details));
  await expectOk("the site's header carries the device (no column needed)", async () => {
    await exec(`select set_config('request.headers', '{"x-va-device":"${DEV}","user-agent":"Mozilla/5.0"}', false)`);
    await as(null, `insert into public.leads (name, phone, kind, property_id) values ('هيدر','01011110010','inquiry','${p1}')`);
    await exec(`select set_config('request.headers', '', false)`);
    return sys(`select device, intent_score from public.leads where phone = '01011110010'`);
  }, (r) => r[0].device === DEV && r[0].intent_score >= 90);
  await expectOk("a one-look visitor gets a low score", async () => {
    await as(null, `insert into public.leads (name, phone, kind, property_id, device) values ('بارد','01011110002','inquiry','${p1}','${COLD}')`);
    return sys(`select intent_score, intent_confidence, intent_reasons from public.leads where phone = '01011110002'`);
  }, (r) => r[0].intent_score === 30 && r[0].intent_confidence === "low" && r[0].intent_reasons.length === 0);
  await expectOk("no device and no account: no score (not zero)", async () => {
    await as(null, `insert into public.leads (name, phone, kind) values ('واتساب','01011110003','request')`);
    return sys(`select intent_score, intent_confidence from public.leads where phone = '01011110003'`);
  }, (r) => r[0].intent_score === null && r[0].intent_confidence === null);
  await expectOk("a bad device id is dropped, not refused", async () => {
    await as(null, `insert into public.leads (name, phone, device) values ('غلط','01011110004','x; drop')`);
    return sys(`select device, intent_score from public.leads where phone = '01011110004'`);
  }, (r) => r[0].device === null && r[0].intent_score === null);
  await expectOk("a visitor can't plant a score", async () => {
    await as(null, `insert into public.leads (name, phone, intent_score, intent_reasons, intent_notified_at) values ('غشاش','01011110005', 99, '["x"]', now())`);
    return sys(`select intent_score, intent_reasons, intent_notified_at from public.leads where phone = '01011110005'`);
  }, (r) => r[0].intent_score === null && r[0].intent_reasons.length === 0 && r[0].intent_notified_at === null);
  await expectOk("staff editing a lead can't change the score", async () => {
    await as(U.staff, `update public.leads set intent_score = 5, notes = 'x' where phone = '01011110001'`);
    return sys(`select intent_score, notes from public.leads where phone = '01011110001'`);
  }, (r) => r[0].intent_score >= 90 && r[0].notes === "x");
  await expectOk("a signed-in customer's account activity counts too", async () => {
    await ev("devCUSTCUSTCUSTCUST3", U.cust, "save", p2); await ev("devCUSTCUSTCUSTCUST3", U.cust, "view", p2, null, 1); await ev("devCUSTCUSTCUSTCUST3", U.cust, "view", p2);
    await as(U.cust, `insert into public.leads (name, phone, kind, property_id) values ('عميل','01011110006','inquiry','${p2}')`);
    return sys(`select intent_score, intent_reasons from public.leads where phone = '01011110006'`);
  }, (r) => r[0].intent_score >= 60 && r[0].intent_reasons.includes("حفظ العقار في المفضلة"));
  await expectOk("«خصّص تجربتي» off: no score for that customer", async () => {
    await as(U.cust, `select public.set_personalization(false, null)`);
    await as(U.cust, `insert into public.leads (name, phone, kind, property_id) values ('عميل2','01011110007','inquiry','${p2}')`);
    return sys(`select intent_score from public.leads where phone = '01011110007'`);
  }, (r) => r[0].intent_score === null);

  console.log("\nVAIE intent: refresh + alerts");
  await expectOk("the cold visitor comes back and saves: the 10-minute run raises the score", async () => {
    await exec(`begin; select set_config('vaie.write','on', true); update public.leads set intent_at = now() - interval '1 hour' where phone = '01011110002'; commit;`);
    await ev(COLD, null, "view", p1); await ev(COLD, null, "save", p1);
    await sys(`select public.vaie_run()`);
    return sys(`select intent_score from public.leads where phone = '01011110002'`);
  }, (r) => r[0].intent_score > 30);
  await expectOk("75+ tells the team once (admin + staff with leads)", async () => {
    const before = Number((await sys(`select count(*) n from public.notifications where title = 'عميل نيته عالية'`))[0].n);
    await sys(`select public.vaie_run()`); await sys(`select public.vaie_run()`);
    return [before, await sys(`select user_id, title from public.notifications where title = 'عميل نيته عالية'`)];
  }, ([before, r]) => before === 4 && r.length === 4 && new Set(r.map((x) => x.user_id)).size === 2); // 2 hot leads × (admin + staff), and later runs add nothing
  await expectOk("the assigned broker is told too; plain updates can't set the score", async () => {
    await as(U.staff, `insert into public.leads (name, phone, kind, assigned_broker_id) values ('للوسيط','01011110009','request','${BRK}')`);
    await sys(`update public.leads set intent_score = 80 where phone = '01011110009'`);
    const kept = (await sys(`select intent_score from public.leads where phone = '01011110009'`))[0].intent_score;
    await exec(`begin; select set_config('vaie.write','on', true); update public.leads set intent_score = 80 where phone = '01011110009'; commit;`);
    await sys(`select public.vaie_refresh_intent(10)`);
    return [kept, await sys(`select user_id from public.notifications where title = 'عميل نيته عالية' and user_id = '${U.broker}'`)];
  }, ([kept, r]) => kept === null && r.length === 1);
  await expectOk("switch off: new leads get no score", async () => {
    await sys(`update public.app_settings set vaie_intent = false where id = 1`);
    await as(null, `insert into public.leads (name, phone, property_id, device) values ('مقفول','01011110008','${p1}','${DEV}')`);
    await sys(`update public.app_settings set vaie_intent = true where id = 1`);
    return sys(`select intent_score from public.leads where phone = '01011110008'`);
  }, (r) => r[0].intent_score === null);

  console.log("\nVAIE intent: funnel + access");
  await expectOk("funnel counts visitors, interested, leads and stages", async () => {
    await sys(`update public.leads set stage = 'visited' where phone = '01011110001'`);
    return as(U.admin, `select public.vaie_funnel(30) f`);
  }, (r) => { const f = r[0].f; return f.visitors === 2 && f.interested >= 2 && f.leads === 10 && f.viewing === 1 && f.reservation === 0 && f.contacted >= 1 && f.intent.high >= 1; });
  await expectOk("staff can read the funnel", () => as(U.staff, `select public.vaie_funnel(7) f`), (r) => r[0].f.days === 7);
  await expectErr("a broker can't read the funnel", () => as(U.broker, `select public.vaie_funnel(30)`));
  await expectErr("a visitor can't compute intent", () => as(null, `select public.vaie_intent_for('${DEV}', null, '{}')`));
  await expectErr("a customer can't run the refresh", () => as(U.cust, `select public.vaie_refresh_intent(10)`));
}
