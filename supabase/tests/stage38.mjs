import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 38: faculty sign-up", async (t) => {
  const fac = await t.user("fac", { status: "unverified", branch: null, year: null });
  const done = await t.user("done");                                   // already verified
  const admin = await t.user("admin", { role: "admin" });

  const card = (u) => `${u}/front-1.jpg`;
  const submit = (u, name = "Dr. Anita Rao", dept = "Mechanical Engineering", file = card(u)) =>
    t.as(u, "select public.submit_faculty_verification($1, $2, $3)", [name, dept, file]);

  t.check("name and department are required", !!(await submit(fac, " ", "Mechanical Engineering")).error && !!(await submit(fac, "Dr. Rao", "")).error);
  t.check("the ID card photo is required", !!(await submit(fac, "Dr. Anita Rao", "Mechanical Engineering", null)).error);
  t.check("the ID card must be in their own folder", /Invalid ID card/.test(String((await submit(fac, "Dr. Anita Rao", "Mechanical Engineering", card(done))).error || "")));
  const r = await submit(fac);
  t.check("a faculty member submits", !r.error, r.error);
  const p = (await t.admin("select status, person_type, year, id_card_front, branch, full_name from public.profiles where id = $1", [fac])).rows[0];
  t.check("they wait for review, marked as faculty, with their ID card and no year",
    p.status === "pending" && p.person_type === "faculty" && p.year === null && p.id_card_front === card(fac) && p.branch === "Mechanical Engineering", JSON.stringify(p));
  t.check("a verified person cannot resubmit as faculty", /already verified/.test(String((await submit(done)).error || "")));

  const review = (approve, note = null) => t.as(admin, "select public.review_verification($1, $2, $3)", [fac, approve, note]);
  t.check("an admin sends it back", !(await review(false, "Please use your official email")).error);
  t.check("the notice speaks to faculty", (await t.admin("select 1 from public.notifications where user_id = $1 and title = 'Your faculty account needs another look'", [fac])).rows.length === 1);
  t.check("they can submit again", !(await submit(fac)).error);
  t.check("an admin approves", !(await review(true)).error);
  const after = (await t.admin("select status, person_type from public.profiles where id = $1", [fac])).rows[0];
  t.check("they are verified faculty", after.status === "verified" && after.person_type === "faculty", JSON.stringify(after));
  t.check("the approval notice says faculty", (await t.admin("select 1 from public.notifications where user_id = $1 and title = 'Your faculty account was approved'", [fac])).rows.length === 1);
  t.check("signed-out visitors cannot call it", (await t.admin("select has_function_privilege('anon', 'public.submit_faculty_verification(text, text, text)', 'execute') as ok")).rows[0].ok === false);
});
