// Every fourth-year student is listed as a mentor (dashboard-19). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage19.mjs dashboard-15-mentorship.sql dashboard-19-mentor-listing.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 19: fourth years listed without a mentor form", async (t) => {
  const start = (await t.admin("select public.academic_start_year() y")).rows[0].y;
  let roll = 900;
  const student = async (label, year) => {
    const id = await t.user(label, {});
    const yy = String((start - year + 1) % 100).padStart(2, "0");
    await t.admin("update auth.users set email = $2 where id = $1", [id, `${yy}ug1byai${++roll}@bmsit.in`]);
    return id;
  };
  const ok = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !r.error, r.error); return r; };
  const no = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !!r.error || r.rows.length === 0, JSON.stringify(r.rows)); };
  const listed = async (who) => (await t.as(who, "select user_id from public.mentor_directory()")).rows.map((r) => r.user_id);

  const y1 = await student("first", 1);
  const y2 = await student("second", 2);
  const m4 = await student("fourth", 4); // no mentor form filled in
  const m4b = await student("fourth-b", 4);
  const m4hidden = await student("fourth-paused", 4);
  const m4blocked = await student("fourth-blocked", 4);
  const m4sus = await student("fourth-suspended", 4);
  const grad = await student("graduate", 5);

  // --- who appears ---
  t.check("a fourth year with no mentor form is listed", (await listed(y1)).includes(m4));
  t.check("two fourth years are listed", (await listed(y1)).includes(m4b));
  t.check("the listing is visible to any verified student", (await listed(y2)).includes(m4));
  t.check("first and second years are not listed", !(await listed(y1)).includes(y1) && !(await listed(y1)).includes(y2));
  t.check("a graduate is not listed", !(await listed(y1)).includes(grad));
  const row = (await t.as(y1, "select * from public.mentor_directory() where user_id = $1", [m4])).rows[0];
  t.check("the listing shows their branch and year", row && row.year === 4 && row.branch === "Computer Science & Engineering" && Array.isArray(row.domains) && row.domains.length === 0);
  t.check("every listed fourth year has a free place", (await t.as(y1, "select * from public.mentor_slots() where user_id = $1", [m4])).rows[0]?.free === 3);

  // --- pausing, blocking and suspension ---
  await ok("fourth year pauses their listing", m4hidden, "insert into public.mentor_profiles (user_id, domains, active) values ($1, '{dsa}', false)", [m4hidden]);
  t.check("a paused fourth year is not listed", !(await listed(y1)).includes(m4hidden));
  await no("asking a paused mentor is refused", y1, "select public.request_mentor($1, 'Help', '')", [m4hidden]);
  await ok("a fourth year blocks the first year", m4blocked, "insert into public.blocks (blocker, blocked) values ($1, $2)", [m4blocked, y1]);
  t.check("a fourth year who blocked the asker is hidden from them", !(await listed(y1)).includes(m4blocked));
  await t.admin("insert into public.mentor_suspensions (user_id, reason) values ($1, 'test')", [m4sus]);
  t.check("a suspended fourth year is not listed", !(await listed(y1)).includes(m4sus));

  // --- asking works without a mentor form ---
  await ok("first year asks a fourth year with no mentor form", y1, "select public.request_mentor($1, 'DSA help', '')", [m4]);
  await no("a second request to the same mentor is refused", y1, "select public.request_mentor($1, 'Again', '')", [m4]);
  await no("a second year cannot be asked as a mentor", y1, "select public.request_mentor($1, 'Help', '')", [y2]);
  await no("a first year cannot ask a student who is not a fourth year", y1, "select public.request_mentor($1, 'Help', '')", [grad]);

  // --- re-running ---
  const sql = fs.readFileSync(new URL("../dashboard-19-mentor-listing.sql", import.meta.url), "utf8");
  const again = await t.admin(sql).then(() => null, (e) => e.message);
  t.check("dashboard-19 can be run again", !again, again);
});
