// Who receives a company's messages (release 77).
// Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/message-routing.test.mjs
const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  staff: "00000000-0000-0000-0000-000000000007",
  dev: "00000000-0000-0000-0000-00000000000d",
  mgr: "00000000-0000-0000-0000-000000000011",
  s1: "00000000-0000-0000-0000-000000000012",
  s2: "00000000-0000-0000-0000-000000000013",
  s3: "00000000-0000-0000-0000-000000000014",
  other: "00000000-0000-0000-0000-000000000015",
};
const DEV = "d0000000-0000-0000-0000-000000000001";
const OTH = "d0000000-0000-0000-0000-000000000002";

export default async function ({ as, sys, expectOk, expectErr }) {
  await sys(`insert into auth.users (id, phone) values
    ('${U.admin}','201000000010'), ('${U.staff}','201000000004'), ('${U.dev}','201000000006'), ('${U.mgr}','201000000021'),
    ('${U.s1}','201000000022'), ('${U.s2}','201000000023'), ('${U.s3}','201000000024'), ('${U.other}','201000000025')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.staff}','staff')`);
  await sys(`insert into public.staff_permissions (user_id, perms) values ('${U.staff}', '{"leads":"edit","leads_scope":"all","wa_inbox":"edit"}')`);
  await sys(`insert into public.brokers (id, user_id, slug, name, phone, account_type, is_active) values
    ('${DEV}','${U.dev}','dev','شركة تطوير','201000000006','developer', true),
    ('${OTH}','${U.other}','oth','مطور تاني','201000000025','developer', true)`);
  const member = async (name, phone, role) => (await sys(`insert into public.company_members (company_id, name, phone, role) values ('${DEV}','${name}','${phone}','${role}') returning id`))[0].id;
  const M = { mgr: await member('مدير مبيعات', '201000000021', 'manager'), s1: await member('سيلز ١', '201000000022', 'sales'),
    s2: await member('سيلز ٢', '201000000023', 'sales'), s3: await member('سيلز ٣', '201000000024', 'sales') };
  const cmp = (await sys(`insert into public.compounds (developer_id, name, city, area) values ('${DEV}','كمبوند النخيل','برج العرب','الحي الأول') returning id`))[0].id;
  const cmpOther = (await sys(`insert into public.compounds (developer_id, name, city, area) values ('${OTH}','كمبوند غيره','برج العرب','الحي التاني') returning id`))[0].id;
  const unitNo = (await sys(`insert into public.compound_units (compound_id, unit_type, size, price) values ('${cmp}','شقة',120,1500000) returning unit_no`))[0].unit_no;
  const mall = (await sys(`insert into public.malls (name, kind, developer_id) values ('مول المطور','commercial','${DEV}') returning id`))[0].id;
  const shop = (await sys(`insert into public.properties (broker_id, title, price, type, area, status, review_status, category, mall_id)
    values ('${DEV}','محل في المول',1000000,'محل','الحي الأول','بيع','approved','mall','${mall}') returning id`))[0].id;
  const proj = (await sys(`insert into public.projects (developer_id, name, city, area, review_status) values ('${DEV}','مشروع البحر','العلمين','الساحل','approved') returning id`))[0].id;
  const route = (who, kind, scope, mode, members) =>
    as(who, `insert into public.message_routes (company_id, scope_kind, scope_id, mode, member_ids)
      values ('${DEV}','${kind}',${scope ? `'${scope}'` : "null"},'${mode}', array[${members.map((m) => `'${m}'`).join(",")}]::uuid[]) returning *`);

  console.log("\nSetting who receives");
  await expectErr("sales can't set the rules", () => route(U.s1, "compound", cmp, "one", [M.s1]));
  await expectErr("another company can't set them", () => as(U.other, `insert into public.message_routes (company_id, scope_kind, mode, member_ids) values ('${DEV}','all','one', array['${M.s1}']::uuid[])`));
  await expectErr("«one account» means exactly one", () => route(U.dev, "compound", cmp, "one", [M.s1, M.s2]));
  await expectErr("only the company's own team", async () => {
    const x = (await sys(`insert into public.company_members (company_id, name, phone) values ('${OTH}','غريب','201000000099') returning id`))[0].id;
    return route(U.dev, "all", null, "one", [x]);
  });
  await expectErr("only the company's own compound", () => route(U.dev, "compound", cmpOther, "one", [M.s1]));
  await expectOk("owner: compound → s1 and s2 in turn", () => route(U.dev, "compound", cmp, "rotate", [M.s1, M.s2, M.s1]), (r) => r[0].member_ids.length === 2);
  await expectOk("manager: mall → s2 and s3 together", () => route(U.mgr, "mall", mall, "all", [M.s2, M.s3]));
  await expectErr("one rule per place", () => route(U.dev, "mall", mall, "one", [M.s1]));
  await expectOk("sales can't read the rules", () => as(U.s1, `select * from public.message_routes`), (r) => r.length === 0);
  await expectOk("admin reads them", () => as(U.admin, `select * from public.message_routes`), (r) => r.length === 2);
  await expectErr("the turn counter isn't editable", () => as(U.dev, `update public.message_routes set last_member_id = '${M.s2}'`));

  console.log("\nRequests from the site");
  const compoundLead = async () => {
    await as(null, `insert into public.leads (name, phone, compound_id) values ('عميل','0101${Math.floor(1e6 + Math.random() * 8e6)}','${cmp}')`);
    const id = (await sys(`select id from public.leads order by created_at desc, lead_no desc limit 1`))[0].id;
    await as(U.staff, `update public.leads set assigned_broker_id='${DEV}' where id='${id}'`);
    return (await sys(`select assigned_member_id, route_pool from public.leads where id='${id}'`))[0];
  };
  await expectOk("a compound request stays with Value Aqar until handed over", async () => {
    await as(null, `insert into public.leads (name, phone, compound_id) values ('عميل','01012345678','${cmp}')`);
    return sys(`select assigned_member_id from public.leads order by lead_no desc limit 1`);
  }, (r) => r[0].assigned_member_id === null);
  await expectOk("handed to the developer → s1", compoundLead, (r) => r.assigned_member_id === M.s1);
  await expectOk("next one → s2", compoundLead, (r) => r.assigned_member_id === M.s2);
  await expectOk("then s1 again", compoundLead, (r) => r.assigned_member_id === M.s1);
  await expectOk("s1 heard about it", () => sys(`select count(*)::int n from public.notifications where user_id='${U.s1}' and title like 'اتحوّل لك%'`), (r) => r[0].n === 2);
  await expectOk("s1 sees only their own requests", () => as(U.s1, `select assigned_member_id from public.leads`), (r) => r.length === 2 && r.every((x) => x.assigned_member_id === M.s1));
  await expectOk("the manager sees all of them", () => as(U.mgr, `select id from public.leads where assigned_broker_id='${DEV}'`), (r) => r.length === 3);
  await sys(`update public.company_members set is_active=false where id='${M.s2}'`);
  await expectOk("a stopped account is skipped", compoundLead, (r) => r.assigned_member_id === M.s1);
  await sys(`update public.company_members set is_active=true where id='${M.s2}'`);

  const mallLead = async () => {
    await as(null, `insert into public.leads (name, phone, property_id) values ('عميل مول','01099887766','${shop}')`);
    return (await sys(`select id, assigned_broker_id, assigned_member_id, route_pool from public.leads order by lead_no desc limit 1`))[0];
  };
  const ml = await expectOk("a mall inquiry waits for s2 or s3", mallLead, (r) => r.assigned_broker_id === DEV && r.assigned_member_id === null && r.route_pool?.length === 2);
  const mlId = (await sys(`select id from public.leads order by lead_no desc limit 1`))[0].id;
  await expectOk("both heard about it", () => sys(`select count(distinct user_id)::int n from public.notifications where title like 'طلب جديد مستني حد يستلمه%'`), (r) => r[0].n === 2);
  await expectOk("s3 sees it waiting", () => as(U.s3, `select id from public.leads where id='${mlId}'`), (r) => r.length === 1);
  await expectOk("s1 (not in the group) doesn't", () => as(U.s1, `select id from public.leads where id='${mlId}'`), (r) => r.length === 0);
  await expectErr("s1 can't take it", () => as(U.s1, `select public.claim_routed_lead('${mlId}')`));
  await expectOk("sales can't change the group", async () => { await as(U.s3, `update public.leads set route_pool = array['${M.s1}']::uuid[] where id='${mlId}'`); return sys(`select route_pool from public.leads where id='${mlId}'`); }, (r) => r[0].route_pool.length === 2);
  await expectOk("s3 takes it", () => as(U.s3, `select public.claim_routed_lead('${mlId}') ok`), (r) => r[0].ok === true);
  await expectOk("it's s3's now and the group is cleared", () => sys(`select assigned_member_id, route_pool from public.leads where id='${mlId}'`), (r) => r[0].assigned_member_id === M.s3 && r[0].route_pool === null);
  await expectErr("s2 is too late", () => as(U.s2, `select public.claim_routed_lead('${mlId}')`));
  await expectOk("s2 doesn't see it anymore", () => as(U.s2, `select id from public.leads where id='${mlId}'`), (r) => r.length === 0);
  void ml;

  await expectOk("no rule for the project yet: stays with the company", async () => {
    await as(null, `insert into public.leads (name, phone, project_id) values ('عميل مشروع','01055554444','${proj}')`);
    const id = (await sys(`select id from public.leads order by lead_no desc limit 1`))[0].id;
    await as(U.staff, `update public.leads set assigned_broker_id='${DEV}' where id='${id}'`);
    return sys(`select assigned_member_id, route_pool from public.leads where id='${id}'`);
  }, (r) => r[0].assigned_member_id === null && r[0].route_pool === null);
  await expectOk("«everything else» → mgr", () => route(U.dev, "all", null, "one", [M.mgr]));
  await expectOk("now the project goes to mgr", async () => {
    await as(null, `insert into public.leads (name, phone, project_id) values ('عميل مشروع ٢','01055554445','${proj}')`);
    const id = (await sys(`select id from public.leads order by lead_no desc limit 1`))[0].id;
    await as(U.staff, `update public.leads set assigned_broker_id='${DEV}' where id='${id}'`);
    return sys(`select assigned_member_id from public.leads where id='${id}'`);
  }, (r) => r[0].assigned_member_id === M.mgr);
  await expectOk("the owner moves a request to someone else by hand", async () => {
    const id = (await sys(`select id from public.leads where assigned_member_id='${M.mgr}' limit 1`))[0].id;
    return as(U.dev, `update public.leads set assigned_member_id='${M.s2}' where id='${id}' returning assigned_member_id`);
  }, (r) => r[0]?.assigned_member_id === M.s2);

  console.log("\nWhatsApp chats");
  await sys(`insert into public.wa_conversations (phone, name, last_inbound_at) values ('201099999991','عميل واتساب', now()), ('201099999992','عميل مول', now())`);
  await sys(`insert into public.wa_messages (phone, direction, sender, body) values ('201099999991','in','customer','عايز VC-${unitNo}'), ('201099999992','in','customer','محل في المول')`);
  await expectOk("a VC code goes to the next in turn (s2)", async () => {
    await sys(`select public.wa_assign_unit('201099999991','compound',${unitNo})`);
    return sys(`select owner_broker_id, owner_member_id from public.wa_conversations where phone='201099999991'`);
  }, (r) => r[0].owner_broker_id === DEV && r[0].owner_member_id === M.s2);
  await expectOk("asking again keeps the same person", async () => {
    await sys(`select public.wa_assign_unit('201099999991','compound',${unitNo})`);
    return sys(`select owner_member_id from public.wa_conversations where phone='201099999991'`);
  }, (r) => r[0].owner_member_id === M.s2);
  const t1 = (await sys(`select id from public.wa_conversations where phone='201099999991'`))[0].id;
  await expectOk("s2 sees the chat with its messages", async () => [await as(U.s2, `select * from public.wa_owner_threads()`), await as(U.s2, `select * from public.wa_owner_messages('${t1}')`)], (r) => r[0].length === 1 && r[0][0].member_name === "سيلز ٢" && r[1].length === 1);
  await expectOk("s1 doesn't", async () => [await as(U.s1, `select * from public.wa_owner_threads()`), await as(U.s1, `select * from public.wa_owner_messages('${t1}')`)], (r) => r[0].length === 0 && r[1].length === 0);
  await expectOk("owner and manager see it", async () => [await as(U.dev, `select id from public.wa_owner_threads()`), await as(U.mgr, `select id from public.wa_owner_threads()`)], (r) => r[0].length === 1 && r[1].length === 1);
  await expectOk("s1 can't reply, s2 can", async () => [await as(U.s1, `select public.wa_owner_take('${t1}') ok`), await as(U.s2, `select public.wa_owner_take('${t1}') ok`)], (r) => r[0][0].ok === false && r[1][0].ok === true);
  await expectOk("s2 is told each time the customer asks (as the company was before)", () => sys(`select count(*)::int n from public.notifications where user_id='${U.s2}' and title='محادثة واتساب اتحوّلت لك'`), (r) => r[0].n === 2);

  const t2 = (await sys(`select id from public.wa_conversations where phone='201099999992'`))[0].id;
  await expectOk("a mall unit chat waits for s2 or s3", async () => {
    await sys(`select public.wa_assign_owner('201099999992','${shop}')`);
    return sys(`select owner_member_id, owner_pool from public.wa_conversations where phone='201099999992'`);
  }, (r) => r[0].owner_member_id === null && r[0].owner_pool.length === 2);
  await expectOk("s3 sees it as waiting, s1 doesn't see it", async () => [await as(U.s3, `select waiting from public.wa_owner_threads() where id='${t2}'`), await as(U.s1, `select id from public.wa_owner_threads() where id='${t2}'`)], (r) => r[0][0]?.waiting === true && r[1].length === 0);
  await expectOk("s3 replies first and keeps it", async () => { await as(U.s3, `select public.wa_owner_take('${t2}')`); return sys(`select owner_member_id, owner_pool from public.wa_conversations where id='${t2}'`); }, (r) => r[0].owner_member_id === M.s3 && r[0].owner_pool === null);
  await expectOk("s2 can't reply anymore", () => as(U.s2, `select public.wa_owner_take('${t2}') ok`), (r) => r[0].ok === false);
  await expectErr("sales can't hand chats around", () => as(U.s3, `select public.wa_owner_assign('${t2}', '${M.s1}')`));
  await expectErr("only to the company's own team", async () => { const x = (await sys(`select id from public.company_members where company_id='${OTH}' limit 1`))[0].id; return as(U.dev, `select public.wa_owner_assign('${t2}', '${x}')`); });
  await expectOk("the manager hands it to s1", async () => { await as(U.mgr, `select public.wa_owner_assign('${t2}', '${M.s1}')`); return as(U.s1, `select id from public.wa_owner_threads() where id='${t2}'`); }, (r) => r.length === 1);
  await expectOk("the team takes it back: routing cleared", async () => { await as(U.staff, `select public.wa_release_owner('201099999992')`); return sys(`select owner_member_id, owner_pool from public.wa_conversations where id='${t2}'`); }, (r) => r[0].owner_member_id === null && r[0].owner_pool === null);

  console.log("\nCompanies without rules");
  await expectOk("a company with no rule works as before", async () => {
    await sys(`insert into public.wa_conversations (phone, name) values ('201099999993','عميل تالت')`);
    const p = (await sys(`insert into public.properties (broker_id, title, price, type, area, status, review_status) values ('${OTH}','شقة',1,'شقة','الحي الأول','بيع','approved') returning id`))[0].id;
    await sys(`select public.wa_assign_owner('201099999993','${p}')`);
    return sys(`select owner_broker_id, owner_member_id, owner_pool from public.wa_conversations where phone='201099999993'`);
  }, (r) => r[0].owner_broker_id === OTH && r[0].owner_member_id === null && r[0].owner_pool === null);
  await expectOk("deleting a rule is allowed for the owner", () => as(U.dev, `delete from public.message_routes where scope_kind='all' returning id`), (r) => r.length === 1);
  await expectOk("rule changes are in the audit log", () => sys(`select count(*)::int n from public.audit_log where table_name='message_routes'`), (r) => r[0].n === 4);
}
