// Who can see a profile photo (dashboard-29). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage29.mjs dashboard-28-student-details.sql dashboard-29-photo-sharing.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 29: shared profile photos", async (t) => {
  const me = await t.user("me", {});
  const other = await t.user("other", {});
  const unver = await t.user("unverified", { status: "pending" });
  const path = `${me}/avatar.jpg`;
  await t.as(me, "insert into public.student_details (user_id, phone, photo_path) values ($1, '9876543210', $2)", [me, path]);
  await t.as(me, "insert into storage.objects (bucket_id, name, owner) values ('avatars', $1, $2)", [path, me]);

  const files = async (who) => (await t.as(who, "select 1 from storage.objects where bucket_id = 'avatars'")).rows?.length ?? 0;
  const listed = async (who) => (await t.as(who, "select * from public.visible_photos($1)", [[me, other]])).rows || [];

  t.check("another verified student sees the photo", (await files(other)) === 1);
  t.check("and is told only who has one and where", JSON.stringify(await listed(other)) === JSON.stringify([{ user_id: me, photo_path: path }]));
  t.check("the owner sees it", (await files(me)) === 1);
  t.check("an unverified person does not", (await files(unver)) === 0 && (await listed(unver)).length === 0);
  t.check("the other details stay private", (await t.as(other, "select phone from public.student_details")).rows.length === 0);
  const change = await t.as(other, "delete from storage.objects where bucket_id = 'avatars' and name = $1", [path]);
  t.check("another student cannot remove it", !!change.error || change.rowCount === 0);

  await t.admin("insert into public.blocks (blocker, blocked) values ($1, $2)", [me, other]);
  t.check("a blocked student does not see it", (await files(other)) === 0 && (await listed(other)).length === 0);

  const sql = fs.readFileSync(new URL("../dashboard-29-photo-sharing.sql", import.meta.url), "utf8");
  const again = await t.admin(sql).then(() => null, (e) => e.message);
  t.check("dashboard-29 can be run again", !again, again);
});
