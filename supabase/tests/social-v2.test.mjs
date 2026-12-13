// Social auto-post v2 (release 74). Run: PGLITE_DIR=… node supabase/tests/run.mjs supabase/migrations supabase/tests/social-v2.test.mjs
// Instant posts for new listings; a new mall / compound / project gets an announcement right away, then one unit a day.
const ADMIN = "00000000-0000-0000-0000-00000000000a";
const DEV = "d0000000-0000-0000-0000-000000000001";

export default async function ({ sys, expectOk, expectErr, as, exec }) {
  await exec(`
    create schema net;
    create table net.posts (id bigserial primary key, url text, body jsonb, headers jsonb);
    create function net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer) returns bigint
      language sql as $$ insert into net.posts (url, body, headers) values (url, body, headers) returning id $$;
  `);
  await sys(`insert into auth.users (id, phone) values ('${ADMIN}', '201000000010')`);
  await sys(`insert into public.user_roles (user_id, role) values ('${ADMIN}', 'admin')`);
  await sys(`insert into public.brokers (id, slug, name, phone, account_type, is_active) values ('${DEV}', 'dev', 'مطور', '201000000020', 'developer', true)`);
  await sys(`select set_config('request.jwt.claim.role', 'service_role', false)`);
  await sys(`update public.app_settings set social_autopost = true, social_since = now() - interval '1 minute' where id = 1`);
  // Groups created from now on get an announcement; the ones before don't.
  await sys(`update public.app_settings set social_groups_since = now() - interval '1 minute' where id = 1`);

  const prop = async (extra = "", cols = "", vals = "") => (await sys(
    `insert into public.properties (title, price, type, area, status, review_status${cols}) values ('شقة', 1000000, 'شقة', 'الحي الأول', 'بيع', 'approved'${vals}) returning id`))[0].id;

  // 1) A new listing goes out right away.
  const p1 = await prop();
  await expectOk("new listing is queued as instant, due now", () => sys(`select kind, instant, next_attempt_at <= now() as due from public.social_posts where property_id = $1`, [p1]),
    (r) => r.length === 1 && r[0].kind === "property" && r[0].instant === true && r[0].due === true);

  // 2) A new mall: announcement now; its units wait for the daily turn.
  const mall = (await sys(`insert into public.malls (name, is_active) values ('مول التجربة', true) returning id`))[0].id;
  await expectOk("new mall gets one instant announcement", () => sys(`select kind, group_type, instant, label from public.social_posts where group_id = $1`, [mall]),
    (r) => r.length === 1 && r[0].kind === "group" && r[0].group_type === "mall" && r[0].instant && r[0].label === "مول التجربة");
  const mu1 = await prop("", ", category, mall_id", `, 'mall', '${mall}'`);
  const mu2 = await prop("", ", category, mall_id", `, 'mall', '${mall}'`);
  await expectOk("a mall unit is not posted by itself", () => sys(`select count(*)::int as n from public.social_posts where property_id in ($1, $2)`, [mu1, mu2]), (r) => r[0].n === 0);
  await sys(`update public.malls set is_active = false where id = $1`, [mall]);
  await sys(`update public.malls set is_active = true where id = $1`, [mall]);
  await expectOk("turning the mall off and on doesn't announce twice", () => sys(`select count(*)::int as n from public.social_posts where group_id = $1 and kind = 'group'`, [mall]), (r) => r[0].n === 1);

  // 3) Compound: announced when approved and active (not while pending).
  const cmp = (await sys(`insert into public.compounds (name, review_status, is_active) values ('ملاذ', 'pending', true) returning id`))[0].id;
  await expectOk("pending compound is not announced", () => sys(`select count(*)::int as n from public.social_posts where group_id = $1`, [cmp]), (r) => r[0].n === 0);
  await sys(`update public.compounds set review_status = 'approved' where id = $1`, [cmp]);
  await expectOk("approved compound is announced", () => sys(`select kind, group_type from public.social_posts where group_id = $1`, [cmp]),
    (r) => r.length === 1 && r[0].kind === "group" && r[0].group_type === "compound");
  const cu = async (type, extraSql = "") => (await sys(`insert into public.compound_units (compound_id, unit_type, size, price${extraSql ? ", status" : ""}) values ($1, $2, 120, 2000000${extraSql}) returning id`, [cmp, type]))[0].id;
  const cuOld = await cu("شقة قديمة");
  await sys(`update public.compound_units set created_at = now() - interval '2 days' where id = $1`, [cuOld]);
  const cuNew = await cu("شقة جديدة");
  await cu("شقة مباعة", ", 'sold'");

  // 4) Project: announced when approved.
  const prj = (await sys(`insert into public.projects (developer_id, name, city, area, review_status) values ('${DEV}', 'مشروع النخيل', 'برج العرب الجديدة', 'الحي الثاني', 'approved') returning id`))[0].id;
  await expectOk("approved project is announced", () => sys(`select count(*)::int as n from public.social_posts where group_id = $1 and kind = 'group'`, [prj]), (r) => r[0].n === 1);

  // 5) An old mall (before the release): no announcement.
  const oldMall = (await sys(`insert into public.malls (name, is_active, created_at) values ('مول قديم', false, now() - interval '30 days') returning id`))[0].id;
  await sys(`update public.malls set is_active = true where id = $1`, [oldMall]);
  await expectOk("a mall added before the release is not announced", () => sys(`select count(*)::int as n from public.social_posts where group_id = $1`, [oldMall]), (r) => r[0].n === 0);

  // 6) Claim: instant first, newest first.
  await expectOk("claim takes the instant posts", () => sys(`select kind, instant from public.social_claim(10)`),
    (r) => r.length >= 4 && r.every((x) => x.instant));
  await sys(`update public.social_posts set status = 'posted' where status = 'processing'`);

  // 7) Daily units: at the hour the announcement went out, one day later.
  const cairoHour = (await sys(`select extract(hour from now() at time zone 'Africa/Cairo')::int as h`))[0].h;
  await sys(`update public.social_posts set created_at = created_at - interval '1 day' where kind = 'group'`);
  if (cairoHour >= 9) {
    await expectOk("daily units: one per mall / compound, at their hour", () => sys(`select public.social_daily_units() as n`), (r) => r[0].n === 2);
    await expectOk("the compound's newest available unit was picked", () => sys(`select unit_id, instant, label from public.social_posts where kind = 'unit' and group_id = $1`, [cmp]),
      (r) => r.length === 1 && r[0].unit_id === cuNew && r[0].instant && r[0].label.startsWith("ملاذ · شقة جديدة"));
    await expectOk("the mall unit is posted through its listing", () => sys(`select property_id from public.social_posts where kind = 'unit' and group_id = $1`, [mall]),
      (r) => r.length === 1 && [mu1, mu2].includes(r[0].property_id));
    await expectOk("not twice the same day", () => sys(`select public.social_daily_units() as n`), (r) => r[0].n === 0);
    await sys(`update public.social_posts set created_at = created_at - interval '1 day' where group_id in ($1, $2)`, [mall, cmp]);
    await expectOk("next day: the next units (never a sold one)", () => sys(`select public.social_daily_units() as n`), (r) => r[0].n === 2);
    await expectOk("compound's older unit came second", () => sys(`select unit_id from public.social_posts where kind = 'unit' and group_id = $1 order by created_at desc limit 1`, [cmp]),
      (r) => r[0].unit_id === cuOld);
    await sys(`update public.social_posts set created_at = created_at - interval '1 day' where group_id in ($1, $2)`, [mall, cmp]);
    await expectOk("when every unit was posted, nothing more", () => sys(`select public.social_daily_units() as n`), (r) => r[0].n === 0);
  } else {
    console.log("  (skipped the daily-hour checks: Cairo time is before 9 AM)");
  }
  await expectOk("switch off: no daily units", async () => {
    await sys(`update public.app_settings set social_autopost = false where id = 1`);
    const r = await sys(`select public.social_daily_units() as n`);
    await sys(`update public.app_settings set social_autopost = true where id = 1`);
    return r;
  }, (r) => r[0].n === 0);

  // 8) Finishing a group post notifies the admins with its name.
  const g = (await sys(`select id from public.social_posts where kind = 'group' and group_id = $1`, [cmp]))[0].id;
  await expectOk("finish names the compound", async () => {
    await sys(`select public.social_finish($1, 'posted', '{}'::jsonb, '')`, [g]);
    return sys(`select message from public.notifications where user_id = $1 order by created_at desc limit 1`, [ADMIN]);
  }, (r) => r.length === 1 && r[0].message.includes("ملاذ"));

  // 9) The scheduler call runs end to end.
  await expectOk("call_social_dispatch runs", () => sys(`select public.call_social_dispatch()`));

  // 10) Access: users can't call the new functions or write posts.
  await expectErr("users can't queue daily units", () => as(ADMIN, `select public.social_daily_units()`));
  await expectErr("users can't announce a group", () => as(ADMIN, `select public.social_enqueue_group('mall', gen_random_uuid(), 'x', now())`));
  await expectErr("anon can't read social posts", () => as(null, `select * from public.social_posts`).then((r) => { if (!r.length) throw new Error("empty"); return r; }));
}
