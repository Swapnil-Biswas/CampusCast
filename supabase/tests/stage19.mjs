// Every fourth-year student is a mentor from their own profile (dashboards 19 and 20). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage19.mjs dashboard-15-mentorship.sql dashboard-19-mentor-listing.sql dashboard-20-mentor-from-profile.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 19: fourth years are mentors from their profile", async (t) => {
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
  const row = async (who, id) => (await t.as(who, "select * from public.mentor_directory() where user_id = $1", [id])).rows[0];

  const y1 = await student("first", 1);
  const y2 = await student("second", 2);
  const m4 = await student("fourth", 4); // no Connect profile
  const m4b = await student("fourth-b", 4);
  const m4p = await student("fourth-profile", 4);
  const m4blocked = await student("fourth-blocked", 4);
  const m4sus = await student("fourth-suspended", 4);
  const grad = await student("graduate", 5);
  // Older email format: 1by23cs238@bmsit.in. The batch is the two digits after "1by".
  const oldFourth = await t.user("old-format-fourth", {});
  await t.admin("update auth.users set email = $2 where id = $1", [oldFourth, `1by${String((start - 4 + 1) % 100).padStart(2, "0")}cs${++roll}@bmsit.in`]);
  const oldFirst = await t.user("old-format-first", {});
  await t.admin("update auth.users set email = $2 where id = $1", [oldFirst, `1by${String((start - 1 + 1) % 100).padStart(2, "0")}cs${++roll}@bmsit.in`]);
  t.check("an older-format email gives the year of study", (await t.admin("select public.study_year($1) y", [oldFourth])).rows[0].y === 4);
  t.check("an older-format first year gives year 1", (await t.admin("select public.study_year($1) y", [oldFirst])).rows[0].y === 1);
  t.check("an older-format fourth year is listed", (await listed(y1)).includes(oldFourth));
  t.check("an older-format first year is not listed", !(await listed(y1)).includes(oldFirst));

  // --- who appears ---
  t.check("a fourth year with no profile is listed", (await listed(y1)).includes(m4));
  t.check("two fourth years are listed", (await listed(y1)).includes(m4b));
  t.check("the listing is visible to any verified student", (await listed(y2)).includes(m4));
  t.check("first and second years are not listed", !(await listed(y1)).includes(y1) && !(await listed(y1)).includes(y2));
  t.check("a graduate is not listed", !(await listed(y1)).includes(grad));
  const r4 = await row(y1, m4);
  t.check("the listing shows their branch and year", r4 && r4.year === 4 && r4.branch === "Computer Science & Engineering" && Array.isArray(r4.domains) && r4.domains.length === 0 && r4.bio === null);
  t.check("every listed fourth year has three free places", (await t.as(y1, "select * from public.mentor_slots() where user_id = $1", [m4])).rows[0]?.free === 3);

  // --- the Connect profile supplies the details, only when it is shown ---
  await t.admin("insert into public.people_profiles (user_id, visible, headline, skills, interests) values ($1, true, 'Web and DSA', '{React}', '{DSA}')", [m4p]);
  const shown = await row(y1, m4p);
  t.check("a shown Connect profile gives domains and headline", shown && shown.domains.includes("React") && shown.domains.includes("DSA") && shown.bio === "Web and DSA");
  await t.admin("update public.people_profiles set visible = false where user_id = $1", [m4p]);
  const hidden = await row(y1, m4p);
  t.check("a hidden Connect profile gives no domains or headline", hidden && hidden.domains.length === 0 && hidden.bio === null);
  t.check("the fourth year is still listed when the profile is hidden", !!hidden);

  // --- blocking and suspension ---
  await ok("a fourth year blocks the first year", m4blocked, "insert into public.blocks (blocker, blocked) values ($1, $2)", [m4blocked, y1]);
  t.check("a fourth year who blocked the asker is hidden from them", !(await listed(y1)).includes(m4blocked));
  await t.admin("insert into public.mentor_suspensions (user_id, reason) values ($1, 'test')", [m4sus]);
  t.check("a suspended fourth year is not listed", !(await listed(y1)).includes(m4sus));
  await no("asking a suspended fourth year is refused", y1, "select public.request_mentor($1, 'Help', '')", [m4sus]);

  // --- asking works without a profile ---
  await ok("first year asks a fourth year with no profile", y1, "select public.request_mentor($1, 'DSA help', '')", [m4]);
  await no("a second request to the same mentor is refused", y1, "select public.request_mentor($1, 'Again', '')", [m4]);
  await no("a second year cannot be asked as a mentor", y1, "select public.request_mentor($1, 'Help', '')", [y2]);
  await no("a first year cannot ask a graduate", y1, "select public.request_mentor($1, 'Help', '')", [grad]);

  // --- re-running ---
  const sql = fs.readFileSync(new URL("../dashboard-20-mentor-from-profile.sql", import.meta.url), "utf8");
  const again = await t.admin(sql).then(() => null, (e) => e.message);
  t.check("dashboard-20 can be run again", !again, again);
});
