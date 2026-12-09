// Value Aqar → VALUNIVO (release 58). Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/valunivo.test.mjs
// pg_net is not in PGlite: a stand-in records every post and lets the test write VALUNIVO's answers.
const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  staff: "00000000-0000-0000-0000-000000000007",
  broker: "00000000-0000-0000-0000-000000000005",
  owner: "00000000-0000-0000-0000-000000000006",
};
const BRK = "b0000000-0000-0000-0000-000000000001";
const OWN = "b0000000-0000-0000-0000-000000000002";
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
  await sys(`insert into auth.users (id, phone) values ('${U.admin}','201000000010'), ('${U.staff}','201000000004'), ('${U.broker}','201000000002'), ('${U.owner}','201000000003')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.staff}','staff')`);
  await sys(`insert into public.staff_permissions (user_id, perms) values ('${U.staff}', '{"leads":"edit","leads_scope":"all"}')`);
  await sys(`insert into public.brokers (id, user_id, slug, name, phone, account_type, is_active) values
    ('${BRK}','${U.broker}','brk','وسيط','201000000002','individual', true), ('${OWN}','${U.owner}','own','مالك','201000000003','owner', true)`);
  const prop = async (broker) => (await sys(`insert into public.properties (broker_id, title, price, type, area, status, review_status)
      values (${broker ? `'${broker}'` : "null"}, 'شقة ' || ${broker ? `'${broker}'` : "'فاليو'"}, 1000000, 'شقة', 'برج العرب', 'بيع', 'approved') returning id`))[0].id;
  const pVA = await prop(null), pBRK = await prop(BRK), pOWN = await prop(OWN);
  const posts = async () => (await sys(`select * from net.posts order by id`));
  const lastPost = async () => (await posts()).at(-1);
  const count = async () => (await posts()).length;

  console.log("\nVALUNIVO: off until the admin turns it on");
  await expectOk("a lead while it is off: nothing sent", async () => {
    await as(null, `insert into public.leads (name, phone, details) values ('قبل التشغيل','01010000001','x')`);
    return count();
  }, (n) => n === 0);
  await expectErr("a visitor can't read the settings", () => as(null, `select * from public.valunivo_config`));
  await expectErr("an employee can't read the settings", () => as(U.staff, `select * from public.valunivo_config`));
  await expectErr("an employee can't open the admin's box", () => as(U.staff, `select public.valunivo_status()`));
  await expectErr("an employee can't change it", () => as(U.staff, `select public.valunivo_save(true, null, '${KEY}')`));
  await expectErr("on without a key is refused", () => as(U.admin, `select public.valunivo_save(true, null, null)`));
  await expectOk("the admin pastes the key and turns it on", () => as(U.admin, `select public.valunivo_save(true, null, '${KEY}')`));
  await expectOk("the box never shows the key back", () => as(U.admin, `select public.valunivo_status() as s`),
    (r) => r[0].s.active === true && r[0].s.has_key === true && r[0].s.key_hint === "…cdef" && !JSON.stringify(r[0].s).includes(KEY));

  console.log("\nVALUNIVO: leads");
  await expectOk("a website inquiry on Value Aqar's listing is posted with the key", async () => {
    await as(null, `insert into public.leads (name, phone, details, property_id, kind) values ('عميل الموقع','01010000002','عايز أعاين','${pVA}','inquiry')`);
    return lastPost();
  }, (p) => p.url === "https://valunivo.vercel.app/public/hooks/valueaqar" && p.headers["x-value-key"] === KEY && p.body.table === "leads"
    && p.body.type === "INSERT" && p.body.record.phone === "01010000002" && p.body.record.property_id === pVA
    && /^استفسار — .*العقار: شقة فاليو — عايز أعاين$/.test(p.body.record.details));
  await expectOk("a «اطلب عقارك» request: purpose, type, area and budget in the details", async () => {
    await as(null, `insert into public.leads (name, phone, kind, purpose, property_type, area, budget, details) values ('طالب','01010000003','request','rent','شقة','برج العرب',8000,'دور أول')`);
    return lastPost();
  }, (p) => p.body.record.details === "طلب عقار — إيجار — شقة — برج العرب — الميزانية 8,000 ج.م — دور أول");
  await expectOk("an owner's listing request (اعرض عقارك) is sent too", async () => {
    await sys(`insert into public.leads (name, phone, kind, purpose, property_type, area, size_m2, asking_price) values ('مالك','01010000004','listing','sale','شقة','برج العرب',120,1500000)`);
    return lastPost();
  }, (p) => /^صاحب عقار عايز يعرض — شراء — شقة — برج العرب — 120 م² — السعر المطلوب 1,500,000 ج.م$/.test(p.body.record.details));
  await expectOk("a lead on an owner's (مالك) listing is sent", async () => {
    const n = await count();
    await as(null, `insert into public.leads (name, phone, property_id, kind) values ('عميل مالك','01010000005','${pOWN}','inquiry')`);
    return (await count()) - n;
  }, (d) => d === 1);
  await expectOk("a lead on a broker's listing is NOT sent (the broker's client)", async () => {
    const n = await count();
    await as(null, `insert into public.leads (name, phone, property_id, kind) values ('عميل الوسيط','01010000006','${pBRK}','inquiry')`);
    return (await count()) - n;
  }, (d) => d === 0);
  await expectOk("a lead sent to a broker from his page is NOT sent", async () => {
    const n = await count();
    await as(null, `insert into public.leads (name, phone, via_broker_id, kind) values ('رسالة لوسيط','01010000007','${BRK}','inquiry')`);
    return (await count()) - n;
  }, (d) => d === 0);
  await expectOk("the admin's manual lead is sent", async () => {
    const n = await count();
    await as(U.admin, `insert into public.leads (name, phone, source, source_note) values ('يدوي','01010000008','phone_call','اتصل بالمكتب')`);
    return (await count()) - n;
  }, (d) => d === 1);
  await expectOk("an import row with «ابعت لـ VALUNIVO» un-ticked is NOT sent", async () => {
    const n = await count();
    await as(U.staff, `insert into public.leads (name, phone, kind, source_note, valunivo_sync) values ('مستورد','01010000009','request','رفع من Excel',false)`);
    return (await count()) - n;
  }, (d) => d === 0);
  await expectOk("a visitor can't switch the sending off", async () => {
    const n = await count();
    await as(null, `insert into public.leads (name, phone, valunivo_sync) values ('زائر','01010000010',false)`);
    return [(await count()) - n, (await sys(`select valunivo_sync from public.leads where phone = '01010000010'`))[0].valunivo_sync];
  }, ([d, s]) => d === 1 && s === true);
  await expectOk("an edit of a lead is not sent again", async () => {
    const n = await count();
    await sys(`update public.leads set details = 'تعديل' where phone = '01010000002'`);
    return (await count()) - n;
  }, (d) => d === 0);
  await expectOk("every lead sent is logged (and the key is not in the log)", () => sys(`select * from public.valunivo_sends where kind = 'lead'`),
    (r) => r.length === 6 && r.every((x) => x.status === "sent" && x.request_id) && !JSON.stringify(r).includes(KEY));

  console.log("\nVALUNIVO: WhatsApp");
  await sys(`insert into public.wa_conversations (phone, name) values ('201010000002','عميل الموقع'), ('201010000020','عميل مع مالك')`);
  await sys(`update public.wa_conversations set owner_broker_id = '${OWN}' where phone = '201010000020'`);
  await expectOk("the client's message is posted with its name", async () => {
    await sys(`insert into public.wa_messages (phone, direction, sender, body, wa_message_id) values ('201010000002','in','customer','الشقة متاحة؟','wamid.A')`);
    return lastPost();
  }, (p) => p.body.table === "wa_messages" && p.body.record.phone === "201010000002" && p.body.record.name === "عميل الموقع"
    && p.body.record.direction === "in" && p.body.record.sender === "customer" && p.body.record.wa_message_id === "wamid.A");
  await expectOk("the bot's reply is posted too", async () => {
    await sys(`insert into public.wa_messages (phone, direction, sender, body, wa_message_id) values ('201010000002','out','bot','أيوه متاحة','wamid.B')`);
    return lastPost();
  }, (p) => p.body.record.sender === "bot" && p.body.record.direction === "out");
  await expectOk("a chat with an owner who is ON: the client's message goes, the owner's own reply doesn't", async () => {
    const n = await count();
    await sys(`insert into public.wa_messages (phone, direction, sender, body) values ('201010000020','in','customer','للمالك')`);
    await sys(`insert into public.wa_messages (phone, direction, sender, body) values ('201010000020','out','owner','رد المالك')`);
    return (await count()) - n;
  }, (d) => d === 1);
  await sys(`insert into public.wa_conversations (phone, name) values ('201010000021','عميل مع وسيط')`);
  await sys(`update public.wa_conversations set owner_broker_id = '${BRK}' where phone = '201010000021'`);
  await expectOk("a chat with a broker who is OFF is NOT posted", async () => {
    const n = await count();
    await sys(`insert into public.wa_messages (phone, direction, sender, body) values ('201010000021','in','customer','للوسيط')`);
    return (await count()) - n;
  }, (d) => d === 0);

  console.log("\nVALUNIVO: the admin picks the accounts");
  const DEV = "b0000000-0000-0000-0000-000000000003";
  const OFC = "b0000000-0000-0000-0000-000000000004";
  await sys(`insert into public.brokers (id, slug, name, phone, account_type, is_active) values
    ('${DEV}','dev','مطور','201000000020','developer', true), ('${OFC}','ofc','مكتب','201000000021','office', true)`);
  const proj = (await sys(`insert into public.projects (developer_id, name, city, area) values ('${DEV}','مشروع المطور','برج العرب','الحي الأول') returning id`))[0].id;
  const unit = (await sys(`insert into public.project_units (project_id, unit_type, size, price) values ('${proj}','شقة',120,1000000) returning id`))[0].id;
  const sent = async (fn) => { const n = await count(); await fn(); return (await count()) - n; };
  await expectOk("starting point by type: brokers/offices off, developers/owners on", () => sys(`select account_type, valunivo_sync from public.brokers order by id`),
    (r) => r.every((x) => x.valunivo_sync === !["individual", "office"].includes(x.account_type)));
  await expectOk("the admin's list shows every account with its listings", () => as(U.admin, `select public.valunivo_accounts() as a`),
    (r) => r[0].a.length === 4 && r[0].a.find((x) => x.id === BRK).listings === 1 && r[0].a.find((x) => x.id === DEV).listings === 1
      && r[0].a.find((x) => x.id === BRK).sync === false);
  await expectErr("an employee can't see the list", () => as(U.staff, `select public.valunivo_accounts()`));
  await expectErr("an employee can't change it", () => as(U.staff, `select public.valunivo_set_accounts(array['${BRK}']::uuid[], true)`));
  await expectOk("a broker can't switch himself on", async () => {
    await as(U.broker, `update public.brokers set valunivo_sync = true where id = '${BRK}'`).catch(() => {});
    return sys(`select valunivo_sync from public.brokers where id = '${BRK}'`);
  }, (r) => r[0].valunivo_sync === false);
  await expectOk("a lead on a developer's project unit (developer ON) is sent with the project", async () => {
    await as(null, `insert into public.leads (name, phone, project_id, project_unit_id, kind) values ('عميل المشروع','01010000030','${proj}','${unit}','inquiry')`);
    return lastPost();
  }, (p) => p.body.record.phone === "01010000030" && p.body.record.project_name === "مشروع المطور");
  await expectOk("the admin turns the developer off → his project leads stay", async () => {
    await as(U.admin, `select public.valunivo_set_accounts(array['${DEV}']::uuid[], false)`);
    return sent(() => as(null, `insert into public.leads (name, phone, project_unit_id, kind) values ('بعد الإيقاف','01010000031','${unit}','inquiry')`));
  }, (d) => d === 0);
  await expectOk("the admin turns the broker on → his listing leads go", async () => {
    await as(U.admin, `select public.valunivo_set_accounts(array['${BRK}']::uuid[], true)`);
    return sent(() => as(null, `insert into public.leads (name, phone, property_id, kind) values ('عميل الوسيط 2','01010000032','${pBRK}','inquiry')`));
  }, (d) => d === 1);
  await expectOk("…and his chats too", () => sent(() => sys(`insert into public.wa_messages (phone, direction, sender, body) values ('201010000021','in','customer','تاني')`)), (d) => d === 1);
  await expectOk("the owner turned off → his listing leads stay", async () => {
    await as(U.admin, `select public.valunivo_set_accounts(array['${OWN}']::uuid[], false)`);
    return sent(() => as(null, `insert into public.leads (name, phone, property_id, kind) values ('عميل مالك 2','01010000033','${pOWN}','inquiry')`));
  }, (d) => d === 0);
  await expectOk("a lead with no listing (اطلب عقارك) always goes", () => sent(() => as(null, `insert into public.leads (name, phone, kind) values ('طلب حر','01010000034','request')`)), (d) => d === 1);
  await expectOk("a new broker signing up starts off, a new developer on (even if he asks)", async () => {
    await sys(`insert into public.brokers (slug, name, phone, account_type, valunivo_sync) values ('nb','جديد','201000000030','individual', true), ('nd','مطور جديد','201000000031','developer', null)`);
    return sys(`select slug, valunivo_sync from public.brokers where slug in ('nb','nd') order by slug`);
  }, (r) => r[0].valunivo_sync === false && r[1].valunivo_sync === true);

  console.log("\nVALUNIVO: answers, retries and the admin's alert");
  const sendOf = async (phone) => (await sys(`select s.* from public.valunivo_sends s where s.kind = 'lead' and s.payload->'record'->>'phone' = '${phone}'`))[0];
  await expectOk("an OK answer closes the send", async () => {
    const s = await sendOf("01010000002");
    await sys(`insert into net._http_response (id, status_code, content) values (${s.request_id}, 200, '{"ok":true}')`);
    await sys(`select public.valunivo_check(now() + interval '1 minute')`);
    return (await sendOf("01010000002")).status;
  }, (st) => st === "ok");
  await expectOk("a server error is tried again (up to 3 times), then the admins are told with the client's name", async () => {
    let s = await sendOf("01010000003");
    for (let i = 0; i < 3; i++) {
      await sys(`insert into net._http_response (id, status_code, content) values (${s.request_id}, 500, 'boom')`);
      await sys(`select public.valunivo_check(now() + interval '1 minute')`);
      s = await sendOf("01010000003");
    }
    const bell = await sys(`select * from public.notifications where user_id = '${U.admin}' and related_url = '/admin?tab=valunivo'`);
    return [s.status, s.attempts, bell];
  }, ([st, at, bell]) => st === "failed" && at === 3 && bell.length === 1 && /طالب/.test(bell[0].title) && !/staff/.test(JSON.stringify(bell)));
  await expectOk("a wrong key (401) is not retried: failed at once, told once", async () => {
    const s = await sendOf("01010000004");
    await sys(`insert into net._http_response (id, status_code, content) values (${s.request_id}, 401, 'Wrong key')`);
    await sys(`select public.valunivo_check(now() + interval '1 minute')`);
    await sys(`select public.valunivo_check(now() + interval '2 minutes')`);
    return [(await sendOf("01010000004")), (await sys(`select count(*)::int n from public.notifications where related_url = '/admin?tab=valunivo'`))[0].n];
  }, ([s, n]) => s.status === "failed" && s.attempts === 1 && n === 2);
  await expectOk("no answer after 5 minutes counts as a failure to retry", async () => {
    const s = await sendOf("01010000005");
    await sys(`select public.valunivo_check(now() + interval '10 minutes')`);
    const t = await sendOf("01010000005");
    return [t.attempts, t.request_id !== s.request_id, t.status];
  }, ([a, changed, st]) => a === 2 && changed && st === "sent");
  await expectOk("the staff never get the alert", () => sys(`select count(*)::int n from public.notifications where user_id = '${U.staff}' and related_url = '/admin?tab=valunivo'`), (r) => r[0].n === 0);

  console.log("\nVALUNIVO: test button and safety");
  await expectOk("«جرّب الربط» posts a ping (no lead)", async () => {
    await as(U.admin, `select public.valunivo_test()`);
    return lastPost();
  }, (p) => p.body.table === "ping");
  await expectErr("an employee can't press it", () => as(U.staff, `select public.valunivo_test()`));
  await expectOk("a broken pg_net never stops a lead from being saved", async () => {
    await exec(`create or replace function net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer) returns bigint
      language plpgsql as $$ begin raise exception 'net down'; end $$;`);
    await as(null, `insert into public.leads (name, phone) values ('رغم العطل','01010000011')`);
    return sys(`select id from public.leads where phone = '01010000011'`);
  }, (r) => r.length === 1);
  await expectOk("…nor a WhatsApp message", () => sys(`insert into public.wa_messages (phone, direction, sender, body) values ('201010000002','in','customer','لسه هنا') returning id`), (r) => r.length === 1);
  await expectOk("turned off: nothing more is sent", async () => {
    await exec(`create or replace function net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer) returns bigint
      language sql as $$ insert into net.posts (url, body, headers) values (url, body, headers) returning id $$;`);
    await as(U.admin, `select public.valunivo_save(false, null, null)`);
    const n = await count();
    await as(null, `insert into public.leads (name, phone) values ('بعد الإيقاف','01010000012')`);
    return (await count()) - n;
  }, (d) => d === 0);
}
