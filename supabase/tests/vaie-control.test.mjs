// Value Aqar Intelligence Engine, phase 5 (release 68): control center — switches, weight versions, indicators,
// «ليه ظهر؟», strip sources, staff section «محرك الذكاء».
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/vaie-control.test.mjs
const U = { admin: "00000000-0000-0000-0000-00000000000a", viewer: "00000000-0000-0000-0000-000000000007", editor: "00000000-0000-0000-0000-000000000008",
  other: "00000000-0000-0000-0000-000000000009", cust: "00000000-0000-0000-0000-0000000000c1", cust2: "00000000-0000-0000-0000-0000000000c2" };
const DEV = "devCONTROLCONTROL01";

export default async function ({ as, sys, expectOk, expectErr, exec }) {
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.viewer}','201000000004'), ('${U.editor}','201000000005'),
    ('${U.other}','201000000006'), ('${U.cust}','201000000031'), ('${U.cust2}','201000000032')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.viewer}','staff'), ('${U.editor}','staff'), ('${U.other}','staff')`);
  await sys(`insert into public.staff_permissions (user_id, perms) values ('${U.viewer}', '{"ai":"view"}'), ('${U.editor}', '{"ai":"edit"}'), ('${U.other}', '{"leads":"edit"}')`);
  const p1 = (await sys(`insert into public.properties (title, price, type, area, status, review_status) values ('شقة', 2000000, 'شقة', 'الحي الأول', 'بيع', 'approved') returning id`))[0].id;

  console.log("\nVAIE control: access");
  await expectOk("the admin and a staff member with «محرك الذكاء» open it", async () =>
    [await as(U.admin, `select public.vaie_admin() r`), await as(U.viewer, `select public.vaie_admin() r`)],
  ([a, v]) => a[0].r.can_edit === true && v[0].r.can_edit === false && a[0].r.settings.vaie_ranking === true && a[0].r.versions.length === 1);
  await expectErr("staff without the section can't", () => as(U.other, `select public.vaie_admin()`));
  await expectErr("customers can't", () => as(U.cust, `select public.vaie_metrics(30)`));
  await expectErr("view-only staff can't change a switch", () => as(U.viewer, `select public.vaie_admin_set('{"vaie_notify":false}')`));

  console.log("\nVAIE control: switches and limits");
  await expectOk("an editor turns notifications off and changes the limits; the rest stays", async () => {
    await as(U.editor, `select public.vaie_admin_set('{"vaie_notify":false,"vaie_notify_daily":2,"vaie_quiet_from":23}')`);
    return sys(`select vaie_notify, vaie_notify_daily, vaie_notify_weekly, vaie_quiet_from, vaie_ranking from public.app_settings`);
  }, (r) => r[0].vaie_notify === false && r[0].vaie_notify_daily === 2 && r[0].vaie_notify_weekly === 4 && r[0].vaie_quiet_from === 23 && r[0].vaie_ranking === true);
  await expectErr("out-of-range limit refused", () => as(U.admin, `select public.vaie_admin_set('{"vaie_notify_daily":50}')`));
  await expectErr("unknown setting refused", () => as(U.admin, `select public.vaie_admin_set('{"site_closed":true}')`));
  await expectErr("retention under 30 days refused", () => as(U.admin, `select public.vaie_admin_set('{"vaie_retention_days":5}')`));

  console.log("\nVAIE control: weight versions");
  let v2 = null;
  await expectOk("saving weights makes a version and puts them in use (public settings too)", async () => {
    v2 = (await as(U.admin, `select public.vaie_weights_save('{"interest":40,"fresh":10}', 'تجربة') id`))[0].id;
    return [await as(null, `select public.vaie_public() -> 'weights' w`), await as(U.admin, `select public.vaie_admin() r`)];
  }, ([p, a]) => p[0].w.interest === 40 && a[0].r.versions[0].note === "تجربة" && a[0].r.versions.length === 2);
  await expectOk("one click back to version #1", async () => {
    await as(U.editor, `select public.vaie_weights_restore(1)`);
    return [await sys(`select vaie_weights w from public.app_settings`), await sys(`select note from public.vaie_weight_versions order by id desc limit 1`)];
  }, ([w, n]) => JSON.stringify(w[0].w) === "{}" && n[0].note === "رجوع لإصدار #1");
  await expectErr("bad weights refused (commission never counts)", () => as(U.admin, `select public.vaie_weights_save('{"commission":30}')`));
  await expectErr("weights over 100 refused", () => as(U.admin, `select public.vaie_weights_save('{"price":300}')`));
  await expectErr("view-only staff can't save weights", () => as(U.viewer, `select public.vaie_weights_save('{"price":30}')`));

  console.log("\nVAIE control: strip sources + indicators");
  await expectOk("a unit opened from a suggestion keeps the strip; anything else is dropped", async () => {
    await exec(`select set_config('request.headers', '{"user-agent":"Mozilla/5.0"}', false)`);
    await as(null, `select public.track_events('${DEV}', '[{"e":"view","k":"property","id":"${p1}","v":{"src":"for_you"}},{"e":"save","k":"property","id":"${p1}","v":{"src":"also"}}]')`);
    await as(null, `select public.track_events('devCONTROLCONTROL02', '[{"e":"view","k":"property","id":"${p1}","v":{"src":"<script>"}}]')`);
    return sys(`select device, event, value from public.user_events order by id`);
  }, (r) => r.length === 3 && r[0].value.src === "for_you" && JSON.stringify(r[1].value) === "{}" && JSON.stringify(r[2].value) === "{}");
  await expectOk("indicators count opens, strip opens, saves, searches and leads", async () => {
    await sys(`insert into public.app_searches (device, label, results) values ('${DEV}','شقة',4), ('${DEV}','فيلا',0)`);
    await as(null, `insert into public.leads (name, phone, kind, property_id, device) values ('عميل','01011112222','inquiry','${p1}','${DEV}')`);
    return as(U.viewer, `select public.vaie_metrics(30) m`);
  }, (r) => { const m = r[0].m; return m.views === 2 && m.rec_views.for_you === 1 && m.saves === 1 && m.searches === 2 && m.searches_found === 1
    && m.leads === 1 && m.visitors === 2 && m.items_viewed === 1 && m.top10_share === 100 && Array.isArray(m.quality) && Array.isArray(m.runs); });

  console.log("\nVAIE control: «ليه ظهر؟»");
  await sys(`insert into public.user_interest_profiles (key, device, types, areas, price_low, price_high, events_30d) values ('d:${DEV}', '${DEV}', '{"شقة":100}', '{"الحي الأول":90}', 1500000, 2500000, 9)`);
  await expectOk("by lead number: the profile, without phone or ids", async () => {
    const no = (await sys(`select lead_no from public.leads where phone = '01011112222'`))[0].lead_no;
    return as(U.viewer, `select public.vaie_explain_profile('VA-${String(no).padStart(6, "0")}') r`);
  }, (r) => r[0].r.found && r[0].r.profile.types["شقة"] === 100 && !("device" in r[0].r.profile) && !("user_id" in r[0].r.profile) && /^عميل \(VA-\d{6}\)$/.test(r[0].r.label));
  await expectOk("by device id", () => as(U.admin, `select public.vaie_explain_profile('${DEV}') r`), (r) => r[0].r.found && r[0].r.profile.events_30d === 9);
  await expectOk("an account that turned «خصّص تجربتي» off is not explained", async () => {
    await sys(`insert into public.user_interest_profiles (key, user_id, types, events_30d) values ('u:${U.cust2}', '${U.cust2}', '{"فيلا":100}', 9)`);
    await as(U.cust2, `insert into public.leads (name, phone, kind) values ('مقفول','01011113333','request')`);
    await sys(`insert into public.vaie_optouts (user_id) values ('${U.cust2}')`);
    const no = (await sys(`select lead_no from public.leads where phone = '01011113333'`))[0].lead_no;
    return as(U.admin, `select public.vaie_explain_profile('${no}') r`);
  }, (r) => r[0].r.found === false && r[0].r.why.includes("خصّص تجربتي"));
  await expectOk("unknown lead / nonsense → a clear message", () => as(U.admin, `select public.vaie_explain_profile('VA-999999') a, public.vaie_explain_profile('x y') b`),
    (r) => r[0].a.found === false && r[0].b.found === false);
  await expectErr("staff without the section can't look anyone up", () => as(U.other, `select public.vaie_explain_profile('${DEV}')`));
}
