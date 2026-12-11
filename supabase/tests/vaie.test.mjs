// Value Aqar Intelligence Engine, phase 1 (release 64): events, refusals, profiles, privacy, access.
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/vaie.test.mjs
const U = { admin: "00000000-0000-0000-0000-00000000000a", cust: "00000000-0000-0000-0000-0000000000c1", other: "00000000-0000-0000-0000-0000000000c2" };
const BRK = "b0000000-0000-0000-0000-000000000001";
const DEV = "devAAAAAAAAAAAAAAAAA1";
const DEV2 = "devBBBBBBBBBBBBBBBBB2";

export default async function ({ as, sys, expectOk, expectErr, exec }) {
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.cust}','201000000031'), ('${U.other}','201000000032')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin')`);
  await sys(`insert into public.brokers (id, slug, name, phone, account_type, is_active) values ('${BRK}','brk','وسيط','201000000002','individual', true)`);
  const prop = async (title, type, area, status, price, pay = null) => (await sys(`insert into public.properties (broker_id, title, price, type, area, city, status, review_status, size, payment_method, installment_years, down_payment)
      values ('${BRK}', '${title}', ${price}, '${type}', '${area}', 'برج العرب', '${status}', 'approved', 120, ${pay ? `'${pay}', 5, 200000` : "null, null, null"}) returning id`))[0].id;
  const a1 = await prop("شقة 1", "شقة", "الحي الأول", "بيع", 2000000, "installment");
  const a2 = await prop("شقة 2", "شقة", "الحي الأول", "بيع", 2600000, "installment");
  const a3 = await prop("شقة 3", "شقة", "الحي التاني", "بيع", 3000000);
  const shop = await prop("محل", "محل", "الحي الخامس", "إيجار", 15000);
  const cmp = (await sys(`insert into public.compounds (name, city, area, is_active, installment_years) values ('كمبوند','برج العرب','الحي الأول', true, 5) returning id`))[0].id;
  const cu = (await sys(`insert into public.compound_units (compound_id, unit_type, size, price, finishing) values ('${cmp}','شقة',130,2400000,'كامل') returning id`))[0].id;

  const track = (uid, dev, events) => as(uid, `select public.track_events($1, $2::jsonb) n`, [dev, JSON.stringify(events)]).then((r) => r[0].n);
  const count = async (where = "true") => Number((await sys(`select count(*) n from public.user_events where ${where}`))[0].n);
  const age = (minutes, where) => sys(`update public.user_events set created_at = created_at - interval '${minutes} minutes' where ${where}`);

  console.log("\nVAIE: recording");
  await expectOk("a visitor's batch is stored", () => track(null, DEV, [
    { e: "view", k: "property", id: a1 }, { e: "dwell", k: "property", id: a1, v: { s: 95 } },
    { e: "photos", k: "property", id: a1, v: { n: 6 } }, { e: "search", k: "search", v: { type: "شقة", area: "الحي الأول", status: "بيع", min: "1800000", max: "2800000" } },
  ]), (n) => n === 4);
  await expectOk("dwell is capped and only the seconds are kept", async () => {
    await track(null, DEV, [{ e: "dwell", k: "property", id: a2, v: { s: 99999, junk: "x" } }]);
    return sys(`select value from public.user_events where event = 'dwell' and item_id = '${a2}'`);
  }, (r) => r.length === 1 && r[0].value.s === 1800 && !r[0].value.junk);
  await expectOk("bad rows are refused: unknown event, missing id, short dwell, search with an id", () => track(null, DEV, [
    { e: "hack", k: "property", id: a1 }, { e: "view", k: "property" }, { e: "dwell", k: "property", id: a1, v: { s: 1 } },
    { e: "search", k: "property", id: a1 },
  ]), (n) => n === 0);
  await expectOk("the same view twice within 30 seconds counts once", async () => {
    await track(null, DEV, [{ e: "view", k: "property", id: a1 }]);
    return count(`device = '${DEV}' and event = 'view' and item_id = '${a1}'`);
  }, (n) => n === 1);
  await expectOk("refusals are counted per day", () => sys(`select * from public.vaie_daily`),
    (r) => r.length === 1 && r[0].bad >= 4 && r[0].repeat >= 1 && r[0].accepted >= 4);

  await expectOk("bots (user agent) are refused", async () => {
    await exec(`select set_config('request.headers', '{"user-agent":"Mozilla/5.0 (compatible; Googlebot/2.1)"}', false)`);
    const n = await track(null, DEV2, [{ e: "view", k: "property", id: a3 }]);
    await exec(`select set_config('request.headers', '{"user-agent":"Mozilla/5.0 (Linux; Android 14) Chrome/131"}', false)`);
    const m = await track(null, DEV2, [{ e: "view", k: "property", id: a3 }]);
    await exec(`select set_config('request.headers', '', false)`);
    return [n, m];
  }, ([n, m]) => n === 0 && m === 1);

  await expectOk("a flood (over 120 a minute from one device) is cut", async () => {
    const many = (c) => Array.from({ length: 40 }, (_, i) => ({ e: "search", k: "search", v: { q: `x${c}-${i}` } }));
    let total = 0;
    for (let i = 0; i < 4; i++) total += await track(null, "floodFLOODfloodFLOOD", many(i));
    return total;
  }, (n) => n === 120);
  await sys(`delete from public.user_events where device = 'floodFLOODfloodFLOOD'`);

  await expectOk("switch off: nothing is recorded", async () => {
    await sys(`update public.app_settings set vaie_tracking = false`);
    const n = await track(null, DEV2, [{ e: "save", k: "property", id: a3 }]);
    await sys(`update public.app_settings set vaie_tracking = true`);
    return n;
  }, (n) => n === 0);

  console.log("\nVAIE: nobody reads the raw data");
  await expectErr("anon can't read events", () => as(null, `select * from public.user_events`));
  await expectErr("a customer can't read events", () => as(U.cust, `select * from public.user_events`));
  await expectErr("a customer can't read profiles directly", () => as(U.cust, `select * from public.user_interest_profiles`));
  await expectErr("a customer can't run the rebuild", () => as(U.cust, `select public.vaie_refresh_profiles(10)`));
  await expectErr("a customer can't see data quality", () => as(U.cust, `select public.vaie_quality(7)`));
  await expectErr("anon can't link a device", () => as(null, `select public.link_my_device('${DEV}')`));

  console.log("\nVAIE: profiles");
  await track(null, DEV, [{ e: "view", k: "property", id: a2 }, { e: "save", k: "property", id: a2 }, { e: "view", k: "compound_unit", id: cu }]);
  await age(1, `device = '${DEV}'`);
  await track(null, DEV, [{ e: "view", k: "property", id: a1 }]); // second visit → repeat
  await expectOk("the job builds the changed profiles", () => sys(`select public.vaie_run() r`), (r) => r[0].r.profiles >= 2);
  const prof = async (uid, dev) => (await as(uid, `select public.my_interest_profile($1) p`, [dev]))[0].p;
  await expectOk("the device's profile: apartments, district 1, sale, installments, price band, interested", () => prof(null, DEV), (p) =>
    p && p.types["شقة"] === 100 && !p.types["محل"] && p.areas["الحي الأول"] === 100 && p.purposes["بيع"] === 100
      && p.pay.installment === 100 && p.finishing["كامل"] > 0 && p.kinds.property === 100 && p.kinds.compound_unit > 0
      && p.price_low >= 1800000 && p.price_high <= 2800000 && p.stage === "interested" && p.recent.length === 3 && p.recent[0].id === a1
      && !("device" in p) && !("user_id" in p));
  await expectOk("another device sees nothing of it", () => prof(null, DEV2), (p) => p && p.recent.length === 1 && p.recent[0].id === a3 && p.stage === "browsing");
  await expectOk("an unchanged profile is not rebuilt", () => sys(`select public.vaie_run() r`), (r) => r[0].r.profiles === 0);
  await expectOk("old activity fades: a month-old shop interest is weaker than today's", async () => {
    await track(null, "fadeFADEfadeFADE01", [{ e: "contact", k: "property", id: shop }]);
    await age(60 * 24 * 30, `device = 'fadeFADEfadeFADE01'`);
    await track(null, "fadeFADEfadeFADE01", [{ e: "view", k: "property", id: a3 }]);
    await sys(`select public.vaie_run()`);
    return prof(null, "fadeFADEfadeFADE01");
  }, (p) => p.types["شقة"] === 100 && p.types["محل"] > 0 && p.types["محل"] < 100 && p.stage === "browsing");

  console.log("\nVAIE: sign-in");
  await expectOk("signing in moves the device's activity to the account", () => as(U.cust, `select public.link_my_device($1) n`, [DEV]), (r) => r[0].n >= 7);
  await expectOk("the device profile is gone; the account's comes on the next run", async () => {
    await sys(`select public.vaie_run()`);
    return [await prof(null, DEV), await prof(U.cust, null)];
  }, ([d, u]) => d === null && u && u.types["شقة"] === 100 && u.stage === "interested");
  await expectOk("a signed-in visitor's new events carry the account", async () => {
    await track(U.cust, DEV, [{ e: "compare", k: "property", id: a3 }]);
    return count(`user_id = '${U.cust}' and event = 'compare'`);
  }, (n) => n === 1);
  await expectOk("comparing moves the stage on", async () => { await sys(`select public.vaie_run()`); return prof(U.cust, null); }, (p) => p.stage === "comparing");
  await expectOk("another account can't read it", () => prof(U.other, DEV), (p) => p === null);
  await expectOk("contact → ready", async () => {
    await track(U.cust, DEV, [{ e: "contact", k: "property", id: a1 }]);
    await sys(`select public.vaie_run()`);
    return prof(U.cust, null);
  }, (p) => p.stage === "ready");

  console.log("\nVAIE: «خصّص تجربتي»");
  await expectOk("turning it off deletes the account's activity and profile", async () => {
    await as(U.cust, `select public.set_personalization(false, $1)`, [DEV]);
    return [await count(`user_id = '${U.cust}' or device = '${DEV}'`), await prof(U.cust, null), (await as(U.cust, `select public.my_personalization() p`))[0].p];
  }, ([n, p, on]) => n === 0 && p === null && on === false);
  await expectOk("while off nothing is recorded for the account, and linking does nothing", async () => {
    const n = await track(U.cust, DEV, [{ e: "view", k: "property", id: a3 }]);
    const l = (await as(U.cust, `select public.link_my_device($1) n`, [DEV2]))[0].n;
    return [n, l];
  }, ([n, l]) => n === 0 && l === 0);
  await expectOk("turning it back on records again", async () => {
    await as(U.cust, `select public.set_personalization(true)`);
    return track(U.cust, DEV, [{ e: "view", k: "property", id: a3 }]);
  }, (n) => n === 1);
  await expectOk("a visitor (no account) can clear the device", async () => {
    await as(null, `select public.set_personalization(false, $1)`, [DEV2]);
    return [await count(`device = '${DEV2}'`), await prof(null, DEV2)];
  }, ([n, p]) => n === 0 && p === null);
  await expectOk("an anon visitor can't wipe an account's activity through a device id", async () => {
    await as(null, `select public.set_personalization(false, $1)`, [DEV]);
    return count(`user_id = '${U.cust}'`);
  }, (n) => n === 1);

  console.log("\nVAIE: retention + admin");
  await expectOk("activity older than the retention is deleted", async () => {
    await track(null, "oldOLDoldOLDold001", [{ e: "view", k: "property", id: a1 }]);
    await age(60 * 24 * 91, `device = 'oldOLDoldOLDold001'`);
    const r = await sys(`select public.vaie_run() r`);
    return [r[0].r.deleted_events, await count(`device = 'oldOLDoldOLDold001'`)];
  }, ([d, n]) => d >= 1 && n === 0);
  await expectOk("the admin sees data quality", () => as(U.admin, `select public.vaie_quality(14) q`),
    (r) => r[0].q.days.length >= 1 && r[0].q.events > 0 && r[0].q.last_run.result.profiles !== undefined);
  await expectOk("the job is logged", () => sys(`select count(*) n from public.job_runs where job = 'vaie_run' and error is null`), (r) => Number(r[0].n) >= 5);
  await expectErr("retention outside 30–365 days is refused", () => sys(`update public.app_settings set vaie_retention_days = 5`));
}
