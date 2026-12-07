// Private student details and profile photos (dashboard-28). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage28.mjs dashboard-28-student-details.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 28: student details", async (t) => {
  const me = await t.user("me", {});
  const other = await t.user("other", {});
  const admin = await t.user("admin", { role: "admin" });
  const count = async (who, sql, p) => (await t.as(who, sql, p)).rows?.length ?? 0;

  const save = await t.as(me, "insert into public.student_details (user_id, phone) values ($1, '9876543210') on conflict (user_id) do update set phone = excluded.phone", [me]);
  t.check("a student saves their own details", !save.error, save.error);
  t.check("they can read them", (await count(me, "select 1 from public.student_details where user_id = $1", [me])) === 1);
  t.check("another student cannot", (await count(other, "select 1 from public.student_details where user_id = $1", [me])) === 0);
  t.check("an admin cannot", (await count(admin, "select 1 from public.student_details where user_id = $1", [me])) === 0);
  t.check("nobody writes another person's row", !!(await t.as(other, "insert into public.student_details (user_id) values ($1)", [admin])).error);
  const edit = await t.as(other, "update public.student_details set phone = '0' where user_id = $1", [me]);
  t.check("or changes it", !!edit.error || edit.rowCount === 0);
  t.check("a photo path in someone else's folder is refused", !!(await t.as(me, "update public.student_details set photo_path = $2 where user_id = $1", [me, `${other}/avatar.jpg`])).error);

  const put = (who, name) => t.as(who, "insert into storage.objects (bucket_id, name, owner) values ('avatars', $1, $2)", [name, who]);
  t.check("a student uploads their own photo", !(await put(me, `${me}/avatar.jpg`)).error);
  t.check("not into another folder", !!(await put(other, `${admin}/avatar.jpg`)).error);
  t.check("another student cannot see the photo", (await count(other, "select 1 from storage.objects where bucket_id = 'avatars'")) === 0);

  const sql = fs.readFileSync(new URL("../dashboard-28-student-details.sql", import.meta.url), "utf8");
  const again = await t.admin(sql).then(() => null, (e) => e.message);
  t.check("dashboard-28 can be run again", !again, again);
});
