// A real-estate office as the exclusive marketer of projects / compounds / malls (release 79).
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/office-marketer.test.mjs
const U = {
  admin: "00000000-0000-0000-0000-0000000000a1",
  office: "00000000-0000-0000-0000-0000000000b1",
  mgr: "00000000-0000-0000-0000-0000000000b2",
  sales: "00000000-0000-0000-0000-0000000000b3",
  ind: "00000000-0000-0000-0000-0000000000c1",
  dev: "00000000-0000-0000-0000-0000000000d1",
};
const OFF = "e0000000-0000-0000-0000-000000000001";
const IND = "e0000000-0000-0000-0000-000000000002";
const DEV = "e0000000-0000-0000-0000-000000000003";

export default async function ({ as, sys, expectOk, expectErr }) {
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000110'), ('${U.office}','201000000111'), ('${U.mgr}','201000000112'),
    ('${U.sales}','201000000113'), ('${U.ind}','201000000114'), ('${U.dev}','201000000115')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin')`);
  await sys(`insert into public.brokers (id, user_id, slug, name, phone, account_type, is_active, valunivo_sync) values
    ('${OFF}','${U.office}','vs','فاليو سكوير','201000000111','office', true, true),
    ('${IND}','${U.ind}','ind','وسيط فرد','201000000114','individual', true, true),
    ('${DEV}','${U.dev}','dev','شركة تطوير','201000000115','developer', true, true)`);
  await sys(`insert into public.company_members (company_id, name, phone, role) values
    ('${OFF}','مدير','201000000112','manager'), ('${OFF}','سيلز','201000000113','sales')`);

  console.log("\nProjects");
  const addProject = (who, owner, name) => as(who, `insert into public.projects (developer_id, name, city, area, developer_name)
    values ('${owner}','${name}','العلمين','الساحل','شركة المطور الحقيقي') returning id, developer_name`);
  let proj;
  await expectOk("office owner adds a project with the developer's name", async () => (proj = (await addProject(U.office, OFF, "مشروع المكتب"))[0]), (r) => r.developer_name === "شركة المطور الحقيقي");
  await expectOk("office manager adds one too", () => addProject(U.mgr, OFF, "مشروع المدير"));
  await expectErr("office sales can't", () => addProject(U.sales, OFF, "مشروع السيلز"));
  await expectErr("an individual broker can't", () => addProject(U.ind, IND, "مشروع الفرد"));
  await expectOk("office edits its project's developer name", () => as(U.office, `update public.projects set developer_name = 'مطور تاني' where id = '${proj.id}' returning developer_name`), (r) => r[0]?.developer_name === "مطور تاني");
  await expectErr("developer name is at most 150 letters", () => as(U.office, `update public.projects set developer_name = repeat('x', 151) where id = '${proj.id}'`));
  await expectOk("a developer still adds its own", () => as(U.dev, `insert into public.projects (developer_id, name, city, area) values ('${DEV}','مشروع المطور','العلمين','الساحل') returning id`));

  console.log("\nCompounds");
  let cmp;
  await expectOk("office adds a compound with the developer's name", async () => (cmp = (await as(U.office, `insert into public.compounds (developer_id, name, city, area, developer_name)
    values ('${OFF}','كمبوند المكتب','برج العرب','الحي الأول','شركة المطور الحقيقي') returning id`))[0]));
  await expectOk("office sees it in my compounds", () => as(U.office, `select * from public.my_compounds()`), (r) => r.some((x) => x.compound_id === cmp.id && x.role === "owner"));
  await expectErr("a compound can't belong to an individual", () => sys(`insert into public.compounds (developer_id, name, city, area) values ('${IND}','كمبوند الفرد','برج العرب','الحي الأول')`));
  await expectOk("admin links an office to a compound", () => as(U.admin, `insert into public.compounds (developer_id, name, city, area) values ('${OFF}','كمبوند من الأدمن','برج العرب','الحي الأول') returning id`));

  console.log("\nMalls");
  let mall;
  await expectOk("admin links an office to a mall with the developer's name", async () => (mall = (await as(U.admin, `insert into public.malls (name, kind, developer_id, developer_name)
    values ('مول المكتب','commercial','${OFF}','شركة المطور الحقيقي') returning id, developer_name`))[0]), (r) => r.developer_name === "شركة المطور الحقيقي");

  console.log("\nVALUNIVO");
  await sys(`update public.projects set review_status = 'approved'`);
  await sys(`update public.compounds set review_status = 'approved', is_active = true`);
  // Offices start off for VALUNIVO; the admin switches them on.
  await expectOk("office is off for VALUNIVO until the admin switches it on", () => sys(`select public.valunivo_item('project', '${proj.id}') as x`), (r) => r[0].x === null);
  await as(U.admin, `update public.brokers set valunivo_sync = true where id = '${OFF}'`);
  const dev = async (kind, id) => (await sys(`select public.valunivo_item('${kind}', '${id}') ->> 'developer' as d`))[0].d;
  await expectOk("project: the developer's name, not the office", () => dev("project", proj.id), (d) => d === "مطور تاني");
  await expectOk("compound: the developer's name", () => dev("compound", cmp.id), (d) => d === "شركة المطور الحقيقي");
  await expectOk("mall: the developer's name", () => dev("mall", mall.id), (d) => d === "شركة المطور الحقيقي");
  const devProj = (await sys(`select id from public.projects where developer_id = '${DEV}'`))[0].id;
  await sys(`update public.projects set developer_name = 'اسم قديم' where id = '${devProj}'`);
  await expectOk("a developer's own project keeps the account's name", () => dev("project", devProj), (d) => d === "شركة تطوير");
  await expectOk("office without a developer name: the office's name", async () => {
    await sys(`update public.projects set developer_name = null where id = '${proj.id}'`);
    return dev("project", proj.id);
  }, (d) => d === "فاليو سكوير");
}
