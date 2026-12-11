// VALUNIVO → Value Aqar: the site pulls VALUNIVO's changes and applies them (release 62).
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/valunivo-two-way.test.mjs
const U = { admin: "00000000-0000-0000-0000-00000000000a", staff: "00000000-0000-0000-0000-000000000007", dev: "00000000-0000-0000-0000-000000000021" };
const DEV = "b0000000-0000-0000-0000-000000000003";
const BRK = "b0000000-0000-0000-0000-000000000001";
const KEY = "va_test_key_1234567890abcdef";

export default async function ({ as, sys, expectOk, expectErr, exec }) {
  await exec(`
    create schema net;
    create table net.posts (id bigserial primary key, method text default 'POST', url text, body jsonb, headers jsonb);
    create table net._http_response (id bigint primary key, status_code int, content text, error_msg text, timed_out boolean);
    create function net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer) returns bigint
      language sql as $$ insert into net.posts (url, body, headers) values (url, body, headers) returning id $$;
    create function net.http_get(url text, params jsonb, headers jsonb, timeout_milliseconds integer) returns bigint
      language sql as $$ insert into net.posts (method, url, headers) values ('GET', url, headers) returning id $$;
    grant usage on schema net to anon, authenticated, service_role;
  `);
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.staff}','201000000004'), ('${U.dev}','201000000021')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.staff}','staff')`);
  await sys(`insert into public.brokers (id, slug, name, phone, account_type, is_active, user_id) values
    ('${DEV}','dev','مطور النخبة','201000000020','developer', true, '${U.dev}'), ('${BRK}','brk','وسيط','201000000002','individual', true, null)`);
  const proj = (await sys(`insert into public.projects (developer_id, name, city, area, review_status) values ('${DEV}','مشروع النخبة','برج العرب','الحي الأول','approved') returning id`))[0].id;
  const pu = (await sys(`insert into public.project_units (project_id, unit_type, size, price, code) values ('${proj}','شقة',120,1000000,'A-12') returning id`))[0].id;
  const cmp = (await sys(`insert into public.compounds (name, city, area, review_status, is_active, developer_id) values ('كمبوند الياسمين','برج العرب','الحي الأول','approved', true, '${DEV}') returning id`))[0].id;
  const cu = (await sys(`insert into public.compound_units (compound_id, unit_type, size, price, code) values ('${cmp}','فيلا',300,5000000,'V-3') returning id`))[0].id;
  const mall = (await sys(`insert into public.malls (name, developer_id, location, is_active) values ('مول النخبة','${DEV}','برج العرب', true) returning id`))[0].id;
  const prop = async (title, status) => (await sys(`insert into public.properties (broker_id, title, price, type, area, city, status, review_status, size)
      values ('${DEV}', '${title}', 2000000, 'شقة', 'الحي الأول', 'برج العرب', '${status}', 'approved', 150) returning id`))[0].id;
  const pRes = await prop("شقة إعادة بيع", "بيع"), pRent = await prop("شقة إيجار", "إيجار"), pW = await prop("شقة هتتسحب", "بيع");
  const gets = async () => sys(`select * from net.posts where method = 'GET' order by id`);
  const run = () => sys(`select public.valunivo_pull_run() as n`);
  const answer = async (body, code = 200) => {
    const g = (await gets()).at(-1);
    await sys(`insert into net._http_response (id, status_code, content) values ($1, $2, $3)`, [g.id, code, typeof body === "string" ? body : JSON.stringify(body)]);
    return g;
  };
  const ch = (id, ref, kind, state, data = {}) => ({ id, ref: `valueaqar:${ref}`, kind, state, data, at: new Date().toISOString() });

  console.log("\nVALUNIVO → site: nothing while the link is off");
  await expectOk("no pull while off", async () => { await run(); return gets(); }, (g) => g.length === 0);

  console.log("\nVALUNIVO → site: pulling");
  await as(U.admin, `select public.valunivo_save(true, null, '${KEY}')`);
  await expectOk("the first pull asks for everything after 0, with the saved key", async () => { await run(); return gets(); },
    (g) => g.length === 1 && g[0].url === "https://valunivo.vercel.app/public/hooks/valueaqar/changes?after=0&limit=200" && g[0].headers["x-value-key"] === KEY);
  await expectOk("no second pull while the first is on its way", async () => { await run(); return gets(); }, (g) => g.length === 1);

  await answer({ changes: [
    ch(1, pu, "unit", "reserved"),
    ch(2, cu, "unit", "sold", { price: "5,200,000" }),
    ch(3, pRent, "listing", "rented"),
    ch(4, pRes, "listing", null, { price: 1900000, title: "شقة إعادة بيع — سعر جديد" }),
    ch(5, pW, "listing", "withdrawn"),
    ch(6, proj, "project", null, { name: "مشروع النخبة الجديد" }),
    ch(7, proj, "new_unit", null, { unit_no: "B-7", unit_type: "دوبلكس", area_m2: 210, price: 3100000, floor: "5", valunivo_id: "inv-1" }),
    ch(8, cmp, "new_unit", null, { unit_no: "V-9", unit_type: "توين هاوس", area_m2: 250, price: 4000000, valunivo_id: "inv-2" }),
    ch(9, mall, "new_unit", null, { unit_no: "S-12", unit_type: "محل", area_m2: 40, price: 3000000, floor: "أرضي", valunivo_id: "inv-3" }),
    ch(10, "00000000-0000-0000-0000-0000000000ff", "unit", "sold"),
    { id: 11, ref: "other:1", kind: "unit", state: "sold" },
  ], more: false });
  await expectOk("the answer is applied in order and the next pull asks after the last one", async () => {
    const n = (await run())[0].n;
    return [n, (await sys(`select pull_after, pull_error from public.valunivo_config`))[0], (await gets()).at(-1).url];
  }, ([n, c, url]) => n === 11 && Number(c.pull_after) === 11 && c.pull_error === null && url.endsWith("/changes?after=11&limit=200"));
  await expectOk("a reservation in VALUNIVO → the project unit is reserved", () => sys(`select status from public.project_units where id = '${pu}'`), (r) => r[0].status === "reserved");
  await expectOk("a contract in VALUNIVO → the compound unit is sold, at the new price", () => sys(`select status, price from public.compound_units where id = '${cu}'`),
    (r) => r[0].status === "sold" && Number(r[0].price) === 5200000);
  await expectOk("a rental deal closed → the listing is taken (sold)", () => sys(`select availability from public.properties where id = '${pRent}'`), (r) => r[0].availability === "sold");
  await expectOk("an edit → the listing's price and title change, still available", () => sys(`select price, title, availability from public.properties where id = '${pRes}'`),
    (r) => Number(r[0].price) === 1900000 && r[0].title === "شقة إعادة بيع — سعر جديد" && r[0].availability === "available");
  await expectOk("withdrawn in VALUNIVO → hidden from the site", () => sys(`select listed_until <= now() as hidden from public.properties where id = '${pW}'`), (r) => r[0].hidden === true);
  await expectOk("the project's new name", () => sys(`select name from public.projects where id = '${proj}'`), (r) => r[0].name === "مشروع النخبة الجديد");
  await expectOk("units added in VALUNIVO are added here (project, compound) and a mall's waits for review", async () => [
    (await sys(`select code, unit_type, size, price, floor from public.project_units where project_id = '${proj}' and code = 'B-7'`))[0],
    (await sys(`select code from public.compound_units where compound_id = '${cmp}' and code = 'V-9'`))[0],
    (await sys(`select review_status, broker_id, category, price, unit_no from public.properties where mall_id = '${mall}'`))[0],
  ], ([a, b, m]) => a && a.unit_type === "دوبلكس" && Number(a.size) === 210 && a.floor === "5" && b && m && m.review_status === "pending" && m.broker_id === DEV && m.category === "mall" && m.unit_no === "S-12");
  // release 63: a mall unit's number apart from its name
  const mu = (await sys(`select id from public.properties where mall_id = '${mall}'`))[0].id;
  await sys(`update public.properties set review_status = 'approved' where id = '${mu}'`);
  await expectOk("a mall unit goes to VALUNIVO with its own number", () => sys(`select public.valunivo_item('property', '${mu}') r`), (r) => r[0].r.unit_no === "S-12");
  await expectErr("a unit number is 30 characters at most", () => sys(`update public.properties set unit_no = repeat('x', 31) where id = '${mu}'`));
  await sys(`insert into public.properties (broker_id, mall_id, title, price, type, category, area, city, status, size, review_status)
    values ('${DEV}', '${mall}', 'G-5-3', 1, 'محل', 'mall', 'x', 'x', 'بيع', 1, 'draft'), ('${DEV}', '${mall}', 'محل واجهة رئيسية', 1, 'محل', 'mall', 'x', 'x', 'بيع', 1, 'draft')`);
  await exec((await import("node:fs")).readFileSync("supabase/migrations/20261211200000_mall-unit-no.sql", "utf8"));
  await expectOk("re-running release 63: a unit named by its number gets it, a named one doesn't", () => sys(`select title, unit_no from public.properties where title in ('G-5-3', 'محل واجهة رئيسية') order by title`),
    (r) => r.length === 2 && r.find((x) => x.title === "G-5-3").unit_no === "G-5-3" && r.find((x) => x.title !== "G-5-3").unit_no === null);
  await expectOk("each change is logged once, unknown items skipped", () => sys(`select id, result from public.valunivo_inbound order by id`),
    (r) => r.length === 11 && r.filter((x) => x.result.startsWith("ok")).length === 9 && r[9].result === "skip: not found" && r[10].result.startsWith("skip"));
  await expectOk("the developer and the admins are told (reserved / sold / rented / withdrawn)", () => sys(`select user_id, type, title from public.notifications where title like 'VALUNIVO:%'`),
    (r) => r.filter((x) => x.user_id === U.dev).length === 4 && r.filter((x) => x.user_id === U.admin).length === 4 && r.some((x) => x.title.includes("اتحجزت")));
  await expectOk("the audit log says it was VALUNIVO", () => sys(`select actor_label from public.audit_log where table_name = 'properties' and row_id = '${pRes}' and action = 'update'`),
    (r) => r.length >= 1 && r.every((x) => x.actor_label === "VALUNIVO"));
  await expectOk("the new unit carries its VALUNIVO id back (so VALUNIVO links it)", async () => {
    const id = (await sys(`select id from public.project_units where code = 'B-7'`))[0].id;
    return sys(`select public.valunivo_item('project_unit', '${id}') r`);
  }, (r) => r[0].r.valunivo_id === "inv-1" && r[0].r.unit_no === "B-7");

  console.log("\nVALUNIVO → site: again, back, and failures");
  await answer({ changes: [ch(5, pW, "listing", "withdrawn"), ch(12, pW, "listing", "available"), ch(13, proj, "new_unit", null, { unit_no: "B-7", valunivo_id: "inv-1" })] });
  await expectOk("an old change is not applied twice; offered again → shown again; the same added unit isn't added twice", async () => {
    await run();
    return [(await sys(`select listed_until from public.properties where id = '${pW}'`))[0],
      (await sys(`select count(*)::int n from public.project_units where code = 'B-7'`))[0].n,
      (await sys(`select count(*)::int n from public.valunivo_inbound`))[0].n];
  }, ([p, units, logged]) => p.listed_until === null && units === 1 && logged === 13);
  await answer("Wrong key", 401);
  await expectOk("a refused pull is noted for the admin box, and the next one is asked", async () => {
    await run();
    return [(await sys(`select pull_error, pull_after from public.valunivo_config`))[0], (await gets()).length];
  }, ([c, g]) => c.pull_error.startsWith("401") && Number(c.pull_after) === 13 && g === 4);
  await expectOk("the admin box shows what came from VALUNIVO", () => as(U.admin, `select public.valunivo_status() s`),
    (r) => r[0].s.inbound.today >= 10 && r[0].s.inbound.error.startsWith("401"));
  await expectErr("an employee can't run the pull", () => as(U.staff, `select public.valunivo_pull_run()`));
  await expectErr("a visitor can't apply a change", () => as(null, `select public.valunivo_apply('{}'::jsonb)`));
  await expectErr("a visitor can't read what came in", () => as(null, `select * from public.valunivo_inbound`));
}
