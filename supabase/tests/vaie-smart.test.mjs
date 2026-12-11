// Value Aqar Intelligence Engine, phase 4 (release 67): also-viewed, smart notifications with limits, A/B tests.
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/vaie-smart.test.mjs
const U = { admin: "00000000-0000-0000-0000-00000000000a", staff: "00000000-0000-0000-0000-000000000007", owner: "00000000-0000-0000-0000-000000000005",
  c1: "00000000-0000-0000-0000-0000000000c1", c2: "00000000-0000-0000-0000-0000000000c2", c3: "00000000-0000-0000-0000-0000000000c3" };
const BRK = "b0000000-0000-0000-0000-000000000001", DVL = "b0000000-0000-0000-0000-000000000002";

export default async function ({ as, sys, expectOk, expectErr, exec }) {
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.staff}','201000000004'), ('${U.owner}','201000000002'),
    ('${U.c1}','201000000031'), ('${U.c2}','201000000032'), ('${U.c3}','201000000033')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.staff}','staff')`);
  await sys(`insert into public.brokers (id, user_id, slug, name, phone, account_type, is_active) values
    ('${BRK}','${U.owner}','brk','وسيط','201000000002','company', true), ('${DVL}', null, 'dev','مطور','201000000003','developer', true)`);
  const prop = async (t, extra = "") => (await sys(`insert into public.properties (broker_id, title, price, type, area, status, review_status${extra ? ", availability" : ""})
    values ('${BRK}', '${t}', 2000000, 'شقة', 'الحي الأول', 'بيع', 'approved'${extra ? `, '${extra}'` : ""}) returning id`))[0].id;
  const p1 = await prop("شقة البحر"), p2 = await prop("شقة الحديقة"), p3 = await prop("شقة الناصية"), p4 = await prop("محجوزة", "reserved");
  const cmp = (await sys(`insert into public.compounds (name, city, area, review_status) values ('كمبوند النخيل','برج العرب الجديدة','الحي الأول','approved') returning id`))[0].id;
  const cu = (await sys(`insert into public.compound_units (compound_id, code, unit_type, size, price) values ('${cmp}','A1','شقة',120,1800000) returning id`))[0].id;
  const ev = (dev, user, e, id, kind = "property", minsAgo = 5) => sys(`insert into public.user_events (device, user_id, event, item_kind, item_id, created_at)
    values ('${dev}', ${user ? `'${user}'` : "null"}, '${e}', '${kind}', '${id}', now() - interval '${minsAgo} minutes')`);
  const notes = (u) => sys(`select type, title, message, related_url from public.notifications where user_id = '${u}' and type = 'smart' order by created_at`);
  // Send outside quiet hours whatever the clock says: quiet hours equal = none.
  await sys(`update public.app_settings set vaie_quiet_from = 0, vaie_quiet_to = 0 where true`);

  console.log("\nVAIE «also viewed»");
  // 3 visitors opened p1 and p2, 2 opened p1 and p3, one crawler opened everything 70 times.
  for (const d of ["devAAAAAAAAAAAAAA01", "devAAAAAAAAAAAAAA02", "devAAAAAAAAAAAAAA03"]) { await ev(d, null, "view", p1); await ev(d, null, "view", p2); }
  for (const d of ["devAAAAAAAAAAAAAA04", "devAAAAAAAAAAAAAA05"]) { await ev(d, null, "view", p1); await ev(d, null, "view", p3); }
  await expectOk("units seen together by 3+ visitors are paired; 2 visitors are not enough", async () => {
    await sys(`select public.vaie_refresh_also()`);
    return as(null, `select public.vaie_also_viewed('${p1}') a, public.vaie_also_viewed('${p2}') b`);
  }, (r) => r[0].a.length === 1 && r[0].a[0] === p2 && r[0].b[0] === p1);
  await expectOk("someone who opened 61+ units doesn't count", async () => {
    const ids = (await sys(`insert into public.properties (broker_id, title, price, type, area, status, review_status)
      select '${BRK}', 'x' || g, 1, 'شقة', 'x', 'بيع', 'approved' from generate_series(1, 60) g returning id`)).map((x) => x.id);
    for (const d of ["devBOTBOTBOTBOTBOT01", "devBOTBOTBOTBOTBOT02", "devBOTBOTBOTBOTBOT03"]) {
      await sys(`insert into public.user_events (device, event, item_kind, item_id) select '${d}', 'view', 'property', unnest(array['${[p1, p3, ...ids].join("','")}']::uuid[])`);
    }
    await sys(`select public.vaie_refresh_also()`);
    return as(null, `select public.vaie_also_viewed('${p1}') a`);
  }, (r) => r[0].a.length === 1 && r[0].a[0] === p2);
  await expectOk("switch off: nothing shown", async () => {
    await sys(`update public.app_settings set vaie_also = false where true`);
    const r = await as(null, `select public.vaie_also_viewed('${p1}') a`);
    await sys(`update public.app_settings set vaie_also = true where true`);
    return r;
  }, (r) => r[0].a.length === 0);
  await expectErr("visitors can't read the pairs table or rebuild it", () => as(null, `select public.vaie_refresh_also()`));

  console.log("\nVAIE smart notifications");
  await as(U.c1, `insert into public.favorites (property_id) values ('${p1}'), ('${p4}')`);
  await as(U.c2, `insert into public.favorites (property_id) values ('${p1}')`);
  await expectOk("a 3% price drop of a favourite is queued for its followers (not the owner)", async () => {
    await as(U.owner, `insert into public.favorites (property_id) values ('${p1}')`);
    await sys(`update public.properties set price = 1900000 where id = '${p1}'`);
    return sys(`select user_id, kind, message from public.vaie_notify_queue order by user_id`);
  }, (r) => r.length === 2 && r.every((x) => x.kind === "price_drop" && x.message.includes("1,900,000 ج.م بدل 2,000,000 ج.م")) && !r.some((x) => x.user_id === U.owner));
  await expectOk("a small change (under 3%) or a rise queues nothing", async () => {
    await sys(`update public.properties set price = 1890000 where id = '${p1}'`);
    await sys(`update public.properties set price = 2500000 where id = '${p2}'`);
    return sys(`select count(*)::int n from public.vaie_notify_queue`);
  }, (r) => r[0].n === 2);
  await expectOk("back on offer is queued too", async () => {
    await sys(`update public.properties set availability = 'available' where id = '${p4}'`);
    return sys(`select kind from public.vaie_notify_queue where user_id = '${U.c1}' order by kind`);
  }, (r) => r.map((x) => x.kind).join() === "back,price_drop");
  await expectOk("sending: one per person per day — the price drop first", async () => {
    await sys(`select public.vaie_send_notifications()`);
    return Promise.all([notes(U.c1), notes(U.c2), sys(`select count(*)::int n from public.vaie_notify_queue`)]);
  }, ([a, b, q]) => a.length === 1 && a[0].title === "نزل سعر عقار في مفضلتك" && a[0].related_url === `/properties/${p1}`
    && b.length === 1 && q[0].n === 1);
  await expectOk("the second one waits for the daily limit", async () => {
    await sys(`select public.vaie_send_notifications()`);
    return notes(U.c1);
  }, (r) => r.length === 1);
  await expectOk("…and goes out a day later", async () => {
    await sys(`update public.vaie_notify_log set sent_at = now() - interval '25 hours' where true`);
    await sys(`select public.vaie_send_notifications()`);
    return notes(U.c1);
  }, (r) => r.length === 2 && r[1].title === "عقار في مفضلتك رجع متاح");
  await expectOk("weekly limit: 4", async () => {
    await sys(`update public.vaie_notify_log set sent_at = now() - interval '2 days' where true`);
    await sys(`insert into public.vaie_notify_log (user_id, kind, item_id, sent_at) select '${U.c1}', 'x', gen_random_uuid(), now() - interval '3 days' from generate_series(1, 2)`);
    await sys(`update public.properties set price = 1700000 where id = '${p4}'`);
    await sys(`select public.vaie_send_notifications()`);
    return Promise.all([notes(U.c1), sys(`select count(*)::int n from public.vaie_notify_queue where user_id = '${U.c1}'`)]);
  }, ([r, q]) => r.length === 2 && q[0].n === 1);
  await exec(`delete from public.vaie_notify_log where true; delete from public.vaie_notify_queue where true`);
  await expectOk("quiet hours: nothing is sent, it waits", async () => {
    await sys(`update public.app_settings set vaie_quiet_from = extract(hour from now() at time zone 'Africa/Cairo'), vaie_quiet_to = (extract(hour from now() at time zone 'Africa/Cairo')::int + 1) % 24 where true`);
    await exec(`select 1`);
    await sys(`update public.properties set price = 1500000 where id = '${p4}'`);
    const n = await sys(`select public.vaie_send_notifications() n`);
    await sys(`update public.app_settings set vaie_quiet_from = 0, vaie_quiet_to = 0 where true`);
    return [n, await sys(`select count(*)::int n from public.vaie_notify_queue`)];
  }, ([n, q]) => n[0].n === 0 && q[0].n === 1);
  await expectOk("the same unit and reason is not repeated within 14 days", async () => {
    await sys(`select public.vaie_send_notifications()`);
    await sys(`update public.vaie_notify_log set sent_at = now() - interval '8 days' where true`);
    await sys(`update public.properties set price = 1400000 where id = '${p4}'`);
    await sys(`select public.vaie_send_notifications()`);
    return sys(`select count(*)::int n from public.notifications where user_id = '${U.c1}' and type = 'smart' and title = 'نزل سعر عقار في مفضلتك' and related_id = '${p4}'`);
  }, (r) => r[0].n === 1);
  await expectOk("a person who turns «اقتراحات ذكية» off gets nothing, and their queue is cleared", async () => {
    await as(U.c2, `insert into public.notification_preferences (user_id, smart_enabled) values ('${U.c2}', false)`);
    await sys(`update public.vaie_notify_log set sent_at = now() - interval '30 days' where true`);
    await sys(`update public.properties set price = 1000000 where id = '${p1}'`);
    await sys(`select public.vaie_send_notifications()`);
    return Promise.all([notes(U.c2), sys(`select count(*)::int n from public.vaie_notify_queue where user_id = '${U.c2}'`)]);
  }, ([r, q]) => r.length === 1 && q[0].n === 0);
  await expectOk("saved compound unit: price drop reaches who saved it (and not who unsaved)", async () => {
    await ev("devCUSTCUSTCUSTCU01", U.c3, "save", cu, "compound_unit", 30);
    await ev("devCUSTCUSTCUSTCU02", U.c2, "save", cu, "compound_unit", 30);
    await ev("devCUSTCUSTCUSTCU02", U.c2, "unsave", cu, "compound_unit", 10);
    await sys(`update public.compound_units set price = 1600000 where id = '${cu}'`);
    return sys(`select user_id, message, url from public.vaie_notify_queue where item_id = '${cu}'`);
  }, (r) => r.length === 1 && r[0].user_id === U.c3 && r[0].message.includes("كمبوند النخيل") && r[0].url === `/compounds/${cmp}`);
  await expectOk("a listing edit never fails because of the engine (switch off = nothing queued)", async () => {
    await exec(`delete from public.vaie_notify_queue where true; update public.app_settings set vaie_notify = false where true`);
    await as(U.owner, `update public.properties set price = 900000 where id = '${p1}'`);
    const q = await sys(`select count(*)::int n from public.vaie_notify_queue`);
    await sys(`update public.app_settings set vaie_notify = true where true`);
    return q;
  }, (r) => r[0].n === 0);

  console.log("\nVAIE new developer units that fit");
  await sys(`insert into public.user_interest_profiles (key, user_id, types, areas, price_low, price_high, events_30d, last_event_at)
    values ('u:${U.c3}', '${U.c3}', '{"شقة":100}', '{"الحي الأول":80}', 1500000, 2200000, 12, now()),
           ('u:${U.c1}', '${U.c1}', '{"فيلا":100}', '{"الحي الأول":100}', 5000000, 8000000, 12, now())`);
  await expectOk("first run only sets the starting point", () => sys(`select public.vaie_queue_matches() n`), (r) => r[0].n === 0);
  await expectOk("a new unit of the right type, area and price is queued for the right person only", async () => {
    await sys(`insert into public.compound_units (compound_id, code, unit_type, size, price) values ('${cmp}','A2','شقة',110,1900000), ('${cmp}','A3','شقة',300,9000000)`);
    await sys(`select public.vaie_queue_matches()`);
    return sys(`select user_id, kind, message from public.vaie_notify_queue where kind = 'new_match'`);
  }, (r) => r.length === 1 && r[0].user_id === U.c3 && r[0].message.includes("1,900,000"));
  await expectOk("«خصّص تجربتي» off: no new-unit suggestions", async () => {
    await as(U.c3, `select public.set_personalization(false, null)`);
    await sys(`select public.vaie_send_notifications()`);
    return sys(`select count(*)::int n from public.notifications where user_id = '${U.c3}' and title = 'وحدة جديدة تناسب اهتمامك'`);
  }, (r) => r[0].n === 0);
  await expectOk("vaie_run does all of it without errors", () => sys(`select public.vaie_run() r`),
    (r) => !r[0].r.error && "sent" in r[0].r && "queued" in r[0].r);
  await expectErr("visitors can't call the senders", () => as(U.c1, `select public.vaie_send_notifications()`));

  console.log("\nVAIE A/B tests");
  await expectErr("only the admin starts a test", () => as(U.staff, `select public.vaie_ab_set('x', '{"fresh":20}')`));
  await expectErr("bad weights are refused", () => as(U.admin, `select public.vaie_ab_set('x', '{"commission":20}')`));
  let ab = null;
  await expectOk("admin starts a test", async () => (ab = await as(U.admin, `select public.vaie_ab_set('الأحدث أهم', '{"fresh":15,"interest":20}') r`)),
    (r) => r[0].r.salt.length === 8 && r[0].r.b.fresh === 15);
  await expectOk("the cached public settings carry only the salt and B's weights", () => as(null, `select public.vaie_public() r`),
    (r) => r[0].r.ab.salt === ab[0].r.salt && r[0].r.ab.b.fresh === 15 && !("name" in r[0].r.ab));
  await expectOk("the group is stable and matches the browser's rule", () => sys(`select public.vaie_ab_variant('abcdefgh', 'salt0001') v, public.vaie_ab_variant('abcdefgi', 'salt0001') w`),
    (r) => { const g = (s) => ([...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 2 === 0 ? "A" : "B"); return r[0].v === g("salt0001abcdefgh") && r[0].w === g("salt0001abcdefgi") && r[0].v !== r[0].w; });
  await expectOk("report per group (admin or staff)", async () => {
    const salt = ab[0].r.salt; const g = (s) => ([...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 2 === 0 ? "A" : "B");
    let a = null, b = null;
    for (let i = 0; !(a && b); i++) { const d = `devABTEST${String(i).padStart(9, "0")}`; if (g(salt + d) === "A") a ??= d; else b ??= d; }
    await ev(a, null, "view", p2, "property", 0); await ev(a, null, "contact", p2, "property", 0);
    await ev(b, null, "view", p2, "property", 0); await ev(b, null, "view", p3, "property", 0);
    await as(null, `insert into public.leads (name, phone, kind, device) values ('تجربة','01011119999','inquiry','${a}')`);
    return as(U.staff, `select public.vaie_ab_report() r`);
  }, (r) => r[0].r.running && r[0].r.groups.A.devices === 1 && r[0].r.groups.A.contacts === 1 && r[0].r.groups.A.leads === 1
    && r[0].r.groups.B.views === 2 && r[0].r.groups.B.leads === 0);
  await expectErr("customers can't read the report", () => as(U.c1, `select public.vaie_ab_report()`));
  await expectOk("admin stops the test", async () => {
    await as(U.admin, `select public.vaie_ab_set(null)`);
    return Promise.all([as(null, `select public.vaie_public() r`), as(U.admin, `select public.vaie_ab_report() r`)]);
  }, ([p, r]) => p[0].r.ab === null && r[0].r.running === false);
}
