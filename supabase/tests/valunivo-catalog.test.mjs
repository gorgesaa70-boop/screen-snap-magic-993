// Value Aqar → VALUNIVO: projects, compounds, units and listings (release 60).
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/valunivo-catalog.test.mjs
const U = { admin: "00000000-0000-0000-0000-00000000000a", staff: "00000000-0000-0000-0000-000000000007" };
const DEV = "b0000000-0000-0000-0000-000000000003";
const BRK = "b0000000-0000-0000-0000-000000000001";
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
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.staff}','201000000004')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.staff}','staff')`);
  await sys(`insert into public.brokers (id, slug, name, phone, account_type, is_active) values
    ('${DEV}','dev','مطور النخبة','201000000020','developer', true), ('${BRK}','brk','وسيط','201000000002','individual', true)`);
  const proj = (await sys(`insert into public.projects (developer_id, name, city, area, review_status) values ('${DEV}','مشروع النخبة','برج العرب','الحي الأول','approved') returning id`))[0].id;
  const unit = (await sys(`insert into public.project_units (project_id, unit_type, size, price, code) values ('${proj}','شقة',120,1000000,'A-12') returning id`))[0].id;
  const pend = (await sys(`insert into public.projects (developer_id, name, city, area, review_status) values ('${DEV}','مشروع لسه بيتراجع','برج العرب','x','pending') returning id`))[0].id;
  const prop = async (broker, title) => (await sys(`insert into public.properties (broker_id, title, price, type, area, city, status, review_status, size)
      values (${broker ? `'${broker}'` : "null"}, '${title}', 2000000, 'شقة', 'الحي الأول', 'برج العرب', 'بيع', 'approved', 150) returning id`))[0].id;
  await sys(`update public.malls set is_active = false where is_active`);   // the seeded malls stay out of these checks
  const pVA = await prop(null, "شقة فاليو"), pBRK = await prop(BRK, "شقة الوسيط");
  const posts = async () => sys(`select * from net.posts order by id`);
  const run = () => sys(`select public.valunivo_catalog_run() as n`);
  const sentSince = async (n) => (await posts()).slice(n);

  console.log("\nVALUNIVO catalog: nothing while the link is off");
  await expectOk("items are queued but not sent while off", async () => {
    await run();
    return [(await posts()).length, (await sys(`select count(*)::int n from public.valunivo_queue`))[0].n];
  }, ([p, q]) => p === 0 && q >= 5);

  console.log("\nVALUNIVO catalog: first fill");
  await as(U.admin, `select public.valunivo_save(true, null, '${KEY}')`);
  await expectOk("the first run sends projects first, then units and listings", async () => {
    await run();
    return posts();
  }, (p) => p.length === 3 && p[0].body.table === "projects" && p[0].body.type === "INSERT"
    && p[0].body.record.name === "مشروع النخبة" && p[0].body.record.developer === "مطور النخبة" && p[0].body.record.location === "الحي الأول، برج العرب"
    && p.some((x) => x.body.table === "project_units" && x.body.record.project_id === proj && x.body.record.unit_no === "A-12" && x.body.record.area_m2 === 120)
    && p.some((x) => x.body.table === "properties" && x.body.record.id === pVA && x.body.record.title === "شقة فاليو" && x.body.record.url.endsWith(pVA))
    && p.every((x) => x.headers["x-value-key"] === KEY));
  await expectOk("not sent: a project still in review, a listing of a broker who is off", async () => {
    const p = await posts();
    return p.some((x) => x.body.record.id === pend || x.body.record.id === pBRK);
  }, (bad) => bad === false);
  await expectOk("the queue is empty after the run", () => sys(`select count(*)::int n from public.valunivo_queue`), (r) => r[0].n === 0);
  await expectOk("catalog sends never ring the admin's bell", () => sys(`select bool_and(alerted) a from public.valunivo_sends where kind = 'catalog'`), (r) => r[0].a === true);

  console.log("\nVALUNIVO catalog: changes");
  await expectOk("a price change → one UPDATE", async () => {
    const n = (await posts()).length;
    await sys(`update public.project_units set price = 1100000 where id = '${unit}'`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 1 && p[0].body.type === "UPDATE" && p[0].body.record.price === 1100000);
  await expectOk("an edit VALUNIVO doesn't care about → nothing sent", async () => {
    const n = (await posts()).length;
    await sys(`update public.properties set is_featured = true where id = '${pVA}'`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 0);
  await expectOk("sold unit → status sold (VALUNIVO switches it off)", async () => {
    const n = (await posts()).length;
    await sys(`update public.project_units set status = 'sold' where id = '${unit}'`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 1 && p[0].body.record.status === "sold");
  await expectOk("a new listing is sent", async () => {
    const n = (await posts()).length;
    await prop(null, "محل جديد");
    await run();
    return sentSince(n);
  }, (p) => p.length === 1 && p[0].body.type === "INSERT" && p[0].body.record.title === "محل جديد");
  await expectOk("a listing hidden by its plan → DELETE", async () => {
    const n = (await posts()).length;
    await sys(`update public.properties set hidden_by_plan = true where id = '${pVA}'`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 1 && p[0].body.type === "DELETE" && p[0].body.record.id === pVA);
  await expectOk("a deleted unit → DELETE with its project", async () => {
    const n = (await posts()).length;
    await sys(`delete from public.project_units where id = '${unit}'`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 1 && p[0].body.type === "DELETE" && p[0].body.table === "project_units" && p[0].body.record.project_id === proj);

  console.log("\nVALUNIVO catalog: follows «مين ليدزه تروح VALUNIVO؟»");
  const unit2 = (await sys(`insert into public.project_units (project_id, unit_type, size, price) values ('${proj}','دوبلكس',200,3000000) returning id`))[0].id;
  await run();
  await expectOk("the admin turns the developer off → his project and units are removed", async () => {
    const n = (await posts()).length;
    await as(U.admin, `select public.valunivo_set_accounts(array['${DEV}']::uuid[], false)`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 2 && p.every((x) => x.body.type === "DELETE") && p.some((x) => x.body.record.id === proj) && p.some((x) => x.body.record.id === unit2));
  await expectOk("the admin turns the broker on → his listing is sent", async () => {
    const n = (await posts()).length;
    await as(U.admin, `select public.valunivo_set_accounts(array['${BRK}']::uuid[], true)`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 1 && p[0].body.record.id === pBRK && p[0].body.record.broker === "وسيط");

  console.log("\nVALUNIVO catalog: the admin's box");
  await expectOk("the box counts what VALUNIVO has, and leaves catalog sends out of the recent list", () => as(U.admin, `select public.valunivo_status() s`),
    (r) => r[0].s.catalog.properties === 2 + 1 - 1 && r[0].s.catalog.projects === 0 && r[0].s.catalog.queued === 0 && r[0].s.recent.every((x) => x.kind !== "catalog"));
  await expectOk("«ابعت من الأول» sends everything again", async () => {
    const n = (await posts()).length;
    await as(U.admin, `select public.valunivo_catalog_resync()`);
    await run();
    return sentSince(n);
  }, (p) => p.length === 2 && p.every((x) => x.body.type === "UPDATE"));
  await expectErr("an employee can't press it", () => as(U.staff, `select public.valunivo_catalog_resync()`));
  await expectErr("an employee can't run the sender", () => as(U.staff, `select public.valunivo_catalog_run()`));
  await expectErr("a visitor can't read the queue", () => as(null, `select * from public.valunivo_queue`));

  console.log("\nVALUNIVO catalog: what a listing carries (release 61)");
  const cmp = (await sys(`insert into public.compounds (name, city, area, review_status, is_active) values ('كمبوند الياسمين','برج العرب','الحي الأول','approved', true) returning id`))[0].id;
  await expectOk("a broker's listing: his account id + name, VA- code, photos, description, no owner data", async () => {
    const n = (await posts()).length;
    await sys(`insert into public.properties (broker_id, title, price, type, area, city, status, review_status, size, compound_id, description, images)
      values ('${BRK}', 'شقة في كمبوند', 1500000, 'شقة', 'الحي الأول', 'برج العرب', 'بيع', 'approved', 110, '${cmp}', 'دور تاني بحري',
        array['https://cdn.example.com/a.jpg','https://cdn.example.com/b.jpg'])`);
    await run();
    return (await sentSince(n)).find((x) => x.body.table === "properties")?.body.record;
  }, (r) => r && r.broker_id === BRK && r.broker_name === "وسيط" && /^VA-\d+$/.test(r.code) && r.description === "دور تاني بحري"
    && r.images.length === 2 && r.compound_name === "كمبوند الياسمين" && r.project_id === cmp && r.owner_phone === undefined);
  await expectOk("Value Aqar's own listing from «اعرض عقارك» carries the owner's name and phone", async () => {
    const lead = (await sys(`insert into public.leads (name, phone, kind) values ('صاحب الشقة','01010000099','listing') returning id`))[0].id;
    const n = (await posts()).length;
    await sys(`insert into public.properties (title, price, type, area, city, status, review_status, size, owner_lead_id)
      values ('شقة مالك', 900000, 'شقة', 'الحي الأول', 'برج العرب', 'إيجار', 'approved', 90, '${lead}')`);
    await run();
    return (await sentSince(n)).find((x) => x.body.table === "properties")?.body.record;
  }, (r) => r && r.owner_name === "صاحب الشقة" && r.owner_phone === "01010000099" && r.broker_id === undefined && r.purpose === "إيجار");
  await expectOk("a mall goes to VALUNIVO's projects ('mall_projects', before the units)", async () => {
    const n = (await posts()).length;
    const mall = (await sys(`insert into public.malls (name, developer_id, location, is_active) values ('مول النخبة','${DEV}','برج العرب', true) returning id`))[0].id;
    await as(U.admin, `select public.valunivo_set_accounts(array['${DEV}']::uuid[], true)`);
    await sys(`insert into public.properties (broker_id, mall_id, title, price, type, area, city, status, review_status, size)
      values ('${DEV}', '${mall}', 'محل 12', 3000000, 'محل', 'الحي الأول', 'برج العرب', 'بيع', 'approved', 40)`);
    await run();
    return [mall, await sentSince(n)];
  }, ([mall, p]) => p[0].body.table !== "properties" && p.some((x) => x.body.table === "mall_projects" && x.body.record.id === mall && x.body.record.name === "مول النخبة" && x.body.record.developer === "مطور النخبة")
    && p.some((x) => x.body.table === "properties" && x.body.record.title === "محل 12" && x.body.record.project_id === mall && x.body.record.mall_name === "مول النخبة"));
  await expectOk("a mall switched off → removed, and its listings move out of it", async () => {
    const n = (await posts()).length;
    await sys(`update public.malls set is_active = false where name = 'مول النخبة'`);
    await run();
    return sentSince(n);
  }, (p) => p.some((x) => x.body.type === "DELETE" && x.body.table === "mall_projects")
    && p.some((x) => x.body.table === "properties" && x.body.record.title === "محل 12" && x.body.record.project_id === undefined));
  await expectOk("the box counts malls with the projects", () => as(U.admin, `select public.valunivo_status() s`), (r) => typeof r[0].s.catalog.projects === "number");
}
