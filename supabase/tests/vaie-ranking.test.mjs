// Value Aqar Intelligence Engine, phase 2 (release 65): ranking switch, weights, popularity list, access.
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/vaie-ranking.test.mjs
const U = { admin: "00000000-0000-0000-0000-00000000000a", cust: "00000000-0000-0000-0000-0000000000c1" };
const BRK = "b0000000-0000-0000-0000-000000000001";

export default async function ({ as, sys, expectOk, expectErr }) {
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.cust}','201000000031')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin')`);
  await sys(`insert into public.brokers (id, slug, name, phone, account_type, is_active) values ('${BRK}','brk','وسيط','201000000002','individual', true)`);
  const prop = async (title) => (await sys(`insert into public.properties (broker_id, title, price, type, area, city, status, review_status, size)
      values ('${BRK}', '${title}', 2000000, 'شقة', 'الحي الأول', 'برج العرب', 'بيع', 'approved', 120) returning id`))[0].id;
  const a = await prop("أ"), b = await prop("ب"), c = await prop("ج");
  const cmp = (await sys(`insert into public.compounds (name, city, area, is_active) values ('كمبوند','برج العرب','الحي الأول', true) returning id`))[0].id;
  const cu = (await sys(`insert into public.compound_units (compound_id, unit_type, size, price) values ('${cmp}','شقة',130,2400000) returning id`))[0].id;

  // a: 10 views + 2 contacts = 20; b: 4 views = 4; c: 1 view = 1 (below 3, left out); unit: 3 visitors, 1 contact = 8.
  await sys(`insert into public.listing_stats_daily (property_id, day, views, contacts) values
    ('${a}', (now() at time zone 'Africa/Cairo')::date - 1, 10, 2), ('${b}', (now() at time zone 'Africa/Cairo')::date - 2, 4, 0),
    ('${c}', (now() at time zone 'Africa/Cairo')::date, 1, 0), ('${c}', (now() at time zone 'Africa/Cairo')::date - 30, 50, 9)`);
  await sys(`insert into public.user_events (device, event, item_kind, item_id) values
    ('devAAAAAAAA1','view','compound_unit','${cu}'), ('devAAAAAAAA1','view','compound_unit','${cu}'),
    ('devBBBBBBBB2','view','compound_unit','${cu}'), ('devCCCCCCCC3','view','compound_unit','${cu}'), ('devCCCCCCCC3','contact','compound_unit','${cu}')`);

  console.log("\nVAIE ranking: popularity");
  await expectOk("the scheduled run builds the list", () => sys(`select public.vaie_run() r`), (r) => r[0].r.popular === 3);
  await expectOk("scores are relative to the most wanted; old days and one-off views left out", () => sys(`select item_id, score from public.vaie_popular order by score desc`),
    (r) => r.length === 3 && r[0].item_id === a && r[0].score === 1 && r[1].item_id === cu && Math.abs(r[1].score - 0.4) < 0.001 && r[2].item_id === b && Math.abs(r[2].score - 0.2) < 0.001);
  await expectOk("a second run replaces the list, not adds to it", async () => { await sys(`select public.vaie_run()`); return sys(`select count(*) n from public.vaie_popular`); }, (r) => Number(r[0].n) === 3);

  console.log("\nVAIE ranking: public feed call");
  await expectOk("a visitor gets on/weights/popular", () => as(null, `select public.vaie_public() j`),
    (r) => r[0].j.on === true && Object.keys(r[0].j.weights).length === 0 && r[0].j.popular[a] === 1);
  await expectOk("weights set by the admin show up", async () => {
    await as(U.admin, `update public.app_settings set vaie_weights = '{"price":40}' where id = 1`);
    return as(null, `select public.vaie_public() j`);
  }, (r) => r[0].j.weights.price === 40);
  await expectErr("weights must be an object", () => as(U.admin, `update public.app_settings set vaie_weights = '[1]' where id = 1`));
  await expectOk("switch off: the site gets on=false and no list; the run stops rebuilding it", async () => {
    await as(U.admin, `update public.app_settings set vaie_ranking = false where id = 1`);
    const j = (await as(null, `select public.vaie_public() j`))[0].j;
    const run = (await sys(`select public.vaie_run() r`))[0].r;
    return [j, run];
  }, ([j, run]) => j.on === false && Object.keys(j.popular).length === 0 && run.popular === 0);
  await expectOk("profiles off also turns personal ranking off", async () => {
    await as(U.admin, `update public.app_settings set vaie_ranking = true, vaie_profiles = false where id = 1`);
    return as(null, `select public.vaie_public() j`);
  }, (r) => r[0].j.on === false);
  await as(U.admin, `update public.app_settings set vaie_profiles = true where id = 1`);

  console.log("\nVAIE ranking: access");
  await expectErr("visitors can't read the table", () => as(null, `select * from public.vaie_popular`));
  await expectErr("customers can't rebuild it", () => as(U.cust, `select public.vaie_refresh_popular()`));
  await expectErr("visitors can't run the job", () => as(null, `select public.vaie_run()`));
  await expectErr("customers can't change the weights", async () => {
    const r = await as(U.cust, `update public.app_settings set vaie_weights = '{"price":99}' where id = 1 returning id`);
    if (!r.length) throw new Error("no rows updated");
  });
}
