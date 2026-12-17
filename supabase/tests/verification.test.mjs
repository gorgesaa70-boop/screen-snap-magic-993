// Account verification (release 82). Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/verification.test.mjs
const U = {
  admin: "00000000-0000-0000-0000-0000000000a1",
  person: "00000000-0000-0000-0000-0000000000b1",
  company: "00000000-0000-0000-0000-0000000000b2",
  owner: "00000000-0000-0000-0000-0000000000b3",
  reviewer: "00000000-0000-0000-0000-0000000000c1",
  viewer: "00000000-0000-0000-0000-0000000000c2",
  other: "00000000-0000-0000-0000-0000000000c3",
  outsider: "00000000-0000-0000-0000-0000000000d1",
};
const B = { person: "b0000000-0000-0000-0000-000000000001", company: "b0000000-0000-0000-0000-000000000002", owner: "b0000000-0000-0000-0000-000000000003" };

export default async function ({ as, sys, expectOk, expectErr }) {
  await sys(`insert into auth.users (id, phone) values ${Object.values(U).map((id, i) => `('${id}','2010000001${String(i).padStart(2, "0")}')`).join(",")}`);
  await sys(`insert into public.user_roles (user_id, role) values ('${U.admin}','admin'), ('${U.reviewer}','staff'), ('${U.viewer}','staff'), ('${U.other}','staff')`);
  await sys(`insert into public.staff_permissions (user_id, perms) values ('${U.reviewer}','{"verification":"edit"}'), ('${U.viewer}','{"verification":"view"}'), ('${U.other}','{"brokers":"edit"}')`);
  await sys(`insert into public.brokers (id, user_id, slug, name, phone, account_type, is_active) values
    ('${B.person}','${U.person}','p','أحمد سمير','201000000101','individual', true),
    ('${B.company}','${U.company}','c','النخبة للتسويق','201000000102','company', true),
    ('${B.owner}','${U.owner}','o','مالك','201000000103','owner', true)`);
  const pf = (uid) => `{"id_front":"${uid}/f.jpg","id_back":"${uid}/b.jpg","selfie":"${uid}/s.jpg"}`;
  const cf = (uid) => `{"cr":"${uid}/cr.pdf","tax":"${uid}/tax.pdf","id_front":"${uid}/f.jpg","id_back":"${uid}/b.jpg"}`;
  const notes = (uid) => sys(`select title, type, related_url from public.notifications where user_id='${uid}' order by created_at`);

  console.log("\nVerification: submitting");
  await expectErr("individual needs the national ID number", () => as(U.person, `insert into public.account_verifications (broker_id, kind, legal_name, files) values ('${B.person}','individual','أحمد سمير','${pf(U.person)}')`));
  await expectErr("individual needs all three files", () => as(U.person, `insert into public.account_verifications (broker_id, kind, legal_name, national_id, files) values ('${B.person}','individual','أحمد سمير','29001011234567','{"id_front":"${U.person}/f.jpg"}')`));
  await expectErr("files must be the submitter's own uploads", () => as(U.person, `insert into public.account_verifications (broker_id, kind, legal_name, national_id, files) values ('${B.person}','individual','أحمد سمير','29001011234567','${pf(U.company)}')`));
  await expectErr("someone else's account can't be submitted", () => as(U.outsider, `insert into public.account_verifications (broker_id, kind, legal_name, national_id, files) values ('${B.person}','individual','أحمد سمير','29001011234567','${pf(U.outsider)}')`));
  await expectErr("owner accounts are not in this phase", () => as(U.owner, `insert into public.account_verifications (broker_id, kind, legal_name, cr_number, tax_number, files) values ('${B.owner}','company','مالك','1','2','${cf(U.owner)}')`));
  const vp = await expectOk("individual submits; decision fields start empty", () => as(U.person,
    `insert into public.account_verifications (broker_id, kind, legal_name, national_id, files, status, reviewed_at) values ('${B.person}','company','أحمد سمير','29001011234567','${pf(U.person)}','approved', now()) returning id, kind, status, reviewed_at`),
    (r) => r[0].kind === "individual" && r[0].status === "pending" && r[0].reviewed_at === null);
  await expectErr("only one request waiting per account", () => as(U.person, `insert into public.account_verifications (broker_id, kind, legal_name, national_id, files) values ('${B.person}','individual','أحمد سمير','29001011234567','${pf(U.person)}')`));
  await expectErr("company needs the register and tax numbers", () => as(U.company, `insert into public.account_verifications (broker_id, kind, legal_name, files) values ('${B.company}','company','النخبة','${cf(U.company)}')`));
  await expectOk("company submits (unexpected keys dropped)", () => as(U.company,
    `insert into public.account_verifications (broker_id, kind, legal_name, cr_number, tax_number, national_id, files) values ('${B.company}','individual','النخبة للتسويق','123456','000-000-000','29001011234567', '{"cr":"${U.company}/cr.pdf","tax":"${U.company}/tax.pdf","id_front":"${U.company}/f.jpg","id_back":"${U.company}/b.jpg","x":"${U.company}/x"}') returning kind, national_id, files`),
    (r) => r[0].kind === "company" && r[0].national_id === "29001011234567" && !("x" in r[0].files));
  await expectOk("the review team hears about new requests (admin + reviewer + viewer, not others)", async () => [await notes(U.admin), await notes(U.reviewer), await notes(U.viewer), await notes(U.other)],
    ([a, r, v, o]) => a.length === 2 && r.length === 2 && v.length === 2 && o.length === 0 && a[0].related_url === "/admin?tab=verify");

  console.log("\nVerification: who sees what");
  await expectOk("an account sees only its own request", () => as(U.person, `select broker_id from public.account_verifications`), (r) => r.length === 1 && r[0].broker_id === B.person);
  await expectOk("outsider sees none", () => as(U.outsider, `select id from public.account_verifications`), (r) => r.length === 0);
  await expectOk("employee without «التوثيق» sees none", () => as(U.other, `select id from public.account_verifications`), (r) => r.length === 0);
  await expectOk("employee with view sees all", () => as(U.viewer, `select id from public.account_verifications`), (r) => r.length === 2);
  await expectOk("visitors can't read requests", () => as(null, `select id from public.account_verifications`).catch(() => []), (r) => r.length === 0);
  await expectOk("account can't change its request", () => as(U.person, `update public.account_verifications set status='approved' returning id`).catch(() => []), (r) => r.length === 0);
  await sys(`insert into storage.objects (bucket_id, name) values ('verification-docs','${U.person}/f.jpg'), ('verification-docs','${U.company}/cr.pdf')`);
  await expectOk("uploader reads own files only", () => as(U.person, `select name from storage.objects where bucket_id='verification-docs'`), (r) => r.length === 1);
  await expectOk("review team reads all files", () => as(U.viewer, `select name from storage.objects where bucket_id='verification-docs'`), (r) => r.length === 2);
  await expectOk("others read no files", () => as(U.other, `select name from storage.objects where bucket_id='verification-docs'`), (r) => r.length === 0);
  await expectErr("upload outside your own folder is refused", () => as(U.person, `insert into storage.objects (bucket_id, name) values ('verification-docs','${U.company}/evil.jpg')`));
  await expectOk("upload into your own folder", () => as(U.person, `insert into storage.objects (bucket_id, name) values ('verification-docs','${U.person}/s.jpg') returning name`));

  console.log("\nVerification: decisions");
  const pid = (await sys(`select id from public.account_verifications where broker_id='${B.person}'`))[0].id;
  const cid = (await sys(`select id from public.account_verifications where broker_id='${B.company}'`))[0].id;
  await expectErr("account can't mark itself verified", async () => {
    await as(U.person, `update public.brokers set verified_at=now() where id='${B.person}'`);
    const r = await sys(`select verified_at from public.brokers where id='${B.person}'`);
    if (r[0].verified_at === null) throw new Error("kept empty"); return r;
  });
  await expectErr("employee editing accounts can't set it directly either", async () => {
    await as(U.other, `update public.brokers set verified_at=now() where id='${B.person}'`);
    const r = await sys(`select verified_at from public.brokers where id='${B.person}'`);
    if (r[0].verified_at === null) throw new Error("kept empty"); return r;
  });
  await expectErr("view-only employee can't decide", () => as(U.viewer, `select public.review_account_verification('${pid}', true, null)`));
  await expectErr("the account itself can't decide", () => as(U.person, `select public.review_account_verification('${pid}', true, null)`));
  await expectErr("rejecting needs a reason", () => as(U.reviewer, `select public.review_account_verification('${cid}', false, '  ')`));
  await expectOk("reviewer approves", async () => { await as(U.reviewer, `select public.review_account_verification('${pid}', true, null)`); return sys(`select (select verified_at from public.brokers where id='${B.person}') v, (select status from public.account_verifications where id='${pid}') s, (select reviewed_by from public.account_verifications where id='${pid}') by`); },
    (r) => r[0].v !== null && r[0].s === "approved" && r[0].by === U.reviewer);
  await expectErr("a decided request can't be decided again", () => as(U.reviewer, `select public.review_account_verification('${pid}', false, 'x')`));
  await expectOk("the account hears it (verification type, opens its tab)", () => notes(U.person).then((r) => r.filter((n) => n.type === "verification")), (r) => r.length === 1 && r[0].type === "verification" && r[0].related_url === "/dashboard?tab=verify");
  await expectOk("visitors see the mark", () => as(null, `select verified_at from public.brokers where id='${B.person}'`), (r) => r[0].verified_at !== null);
  await expectErr("a verified account can't submit again", () => as(U.person, `insert into public.account_verifications (broker_id, kind, legal_name, national_id, files) values ('${B.person}','individual','أحمد سمير','29001011234567','${pf(U.person)}')`));
  await expectOk("admin rejects the company with a reason", async () => { await as(U.admin, `select public.review_account_verification('${cid}', false, 'صورة السجل مش واضحة')`); return sys(`select status, review_note from public.account_verifications where id='${cid}'`); },
    (r) => r[0].status === "rejected" && r[0].review_note === "صورة السجل مش واضحة");
  await expectOk("rejected company can send a new request", () => as(U.company, `insert into public.account_verifications (broker_id, kind, legal_name, cr_number, tax_number, files) values ('${B.company}','company','النخبة للتسويق','123456','000','${cf(U.company)}') returning status`), (r) => r[0].status === "pending");
  await expectOk("decisions are in the audit log", () => sys(`select count(*)::int n from public.audit_log where table_name='account_verifications' and action='update'`), (r) => r[0].n >= 2);

  console.log("\nVerification: losing the mark");
  await expectOk("employee fixing the name keeps the mark", async () => { await as(U.other, `update public.brokers set name='أحمد سمير علي' where id='${B.person}'`); return sys(`select verified_at from public.brokers where id='${B.person}'`); }, (r) => r[0].verified_at !== null);
  await expectOk("the account renaming itself loses the mark", async () => { await as(U.person, `update public.brokers set name='اسم تاني' where id='${B.person}'`); return sys(`select (select verified_at from public.brokers where id='${B.person}') v, (select status from public.account_verifications where id='${pid}') s`); },
    (r) => r[0].v === null && r[0].s === "revoked");
  await expectOk("and can send a new request", () => as(U.person, `insert into public.account_verifications (broker_id, kind, legal_name, national_id, files) values ('${B.person}','individual','اسم تاني','29001011234567','${pf(U.person)}') returning id`));
  const p2 = (await sys(`select id from public.account_verifications where broker_id='${B.person}' and status='pending'`))[0].id;
  await as(U.reviewer, `select public.review_account_verification('${p2}', true, null)`);
  await expectErr("revoking needs a reason", () => as(U.reviewer, `select public.revoke_account_verification('${B.person}', '')`));
  await expectErr("view-only employee can't revoke", () => as(U.viewer, `select public.revoke_account_verification('${B.person}', 'x')`));
  await expectOk("reviewer revokes with a reason", async () => { await as(U.reviewer, `select public.revoke_account_verification('${B.person}', 'البطاقة منتهية')`); return sys(`select (select verified_at from public.brokers where id='${B.person}') v, (select status from public.account_verifications where id='${p2}') s`); },
    (r) => r[0].v === null && r[0].s === "revoked");
  await expectOk("plans no longer give the badge", () => sys(`select count(*)::int n from public.plans where verified_badge`), (r) => r[0].n === 0);
}
