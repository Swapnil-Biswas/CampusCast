import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 37: mobile numbers from sign-up", async (t) => {
  const a = await t.user("stuA", { status: "unverified" });
  const b = await t.user("stuB");
  const admin = await t.user("admin", { role: "admin" });

  const set = (u, p) => t.as(u, "select public.set_my_phone($1) as phone", [p]);
  const r = await set(a, "098765 43210");
  t.check("a student saves their number, stored as +91", !r.error && r.rows[0].phone === "+919876543210", r.error || JSON.stringify(r.rows));
  t.check("a wrong number is refused", /10-digit/.test(String((await set(a, "12345")).error || "")));
  t.check("saving again replaces it", (await set(a, "+91 91234 56789")).rows?.[0]?.phone === "+919123456789");

  const read = async (u) => (await t.as(u, "select user_id, phone from public.profile_contacts")).rows;
  t.check("the student reads their own number", (await read(a)).some((x) => x.user_id === a));
  t.check("another student cannot read it", (await read(b)).length === 0);
  t.check("an admin can read it", (await read(admin)).some((x) => x.user_id === a && x.phone === "+919123456789"));
  t.check("nobody writes the table directly", !!(await t.as(b, "insert into public.profile_contacts (user_id, phone) values ($1, '+919999999999')", [b])).error);
  t.check("nobody edits someone else's number", (await t.as(b, "update public.profile_contacts set phone = '+919999999999' where user_id = $1", [a])).rowCount === 0);
  t.check("signed-out visitors cannot save a number", (await t.admin("select has_function_privilege('anon', 'public.set_my_phone(text)', 'execute') as ok")).rows[0].ok === false);
});
