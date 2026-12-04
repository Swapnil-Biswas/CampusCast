// Lost and found rules (dashboard-24). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage24.mjs dashboard-15-mentorship.sql dashboard-24-found-and-lost.sql
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 24: lost and found", async (t) => {
  const ok = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !r.error, r.error); return r; };
  const no = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !!r.error || r.rowCount === 0, JSON.stringify(r.rows ?? r.error)); return r; };
  const ids = async (who, sql, params) => (await t.as(who, sql, params)).rows.map((r) => r.id);
  const one = async (sql, params) => (await t.admin(sql, params)).rows[0];

  const admin = await t.user("admin", { role: "admin" });
  const finder = await t.user("finder");
  const owner = await t.user("owner");
  const other = await t.user("other student", { year: 3 });
  const unver = await t.user("unverified", { status: "pending" });
  const photo = (uid, n) => `${uid}/1700000000000-${Math.random().toString(36).slice(2, 8)}-${n}.jpg`;
  const ins = "insert into public.found_items (author_id, kind, name, details, photo_path) values ($1, $2, $3, $4, $5) returning id";

  // --- posting ---
  const p1Path = photo(owner, "bottle");
  const p1 = (await ok("a verified student posts a lost item with a photo in their own folder", owner, ins, [owner, "lost", "Blue water bottle", "Near the library gate, 2 pm Monday", p1Path])).rows[0].id;
  await no("a student cannot post with a photo in someone else's folder", owner, ins, [owner, "lost", "Keys", "Near the canteen today", photo(finder, "keys")]);
  await no("a student cannot post as someone else", owner, ins, [finder, "found", "Keys", "Near the canteen today", photo(finder, "keys")]);
  await no("an unverified person cannot post", unver, ins, [unver, "found", "Keys", "Near the canteen today", photo(unver, "keys")]);
  await no("an item cannot be posted as already returned", owner, "insert into public.found_items (author_id, kind, name, details, photo_path, status) values ($1, 'found', 'Keys', 'Near the canteen', $2, 'returned')", [owner, photo(owner, "keys")]);
  await no("a kind other than lost or found is refused", owner, ins, [owner, "stolen", "Keys", "Near the canteen today", photo(owner, "keys")]);
  await no("a name under two letters is refused", owner, ins, [owner, "found", "K", "Near the canteen today", photo(owner, "k")]);
  await no("details under five characters are refused", owner, ins, [owner, "found", "Keys", "here", photo(owner, "k")]);

  // --- who sees what ---
  t.check("another verified student sees an open post", (await ids(other, "select id from public.found_items where id = $1", [p1])).length === 1);
  t.check("an unverified person does not see it", (await ids(unver, "select id from public.found_items where id = $1", [p1])).length === 0);
  t.check("the poster sees their own post", (await ids(owner, "select id from public.found_items where id = $1", [p1])).length === 1);
  t.check("admins see the post too", (await ids(admin, "select id from public.found_items where id = $1", [p1])).length === 1);

  // blocked pairs do not see each other's posts
  await t.admin("insert into public.blocks (blocker, blocked) values ($1, $2)", [other, owner]);
  t.check("a student who was blocked by the poster does not see the post", (await ids(other, "select id from public.found_items where id = $1", [p1])).length === 0);
  await t.admin("delete from public.blocks where blocker = $1 and blocked = $2", [other, owner]);

  // --- editing: the poster changes the status only ---
  await ok("the poster can mark the item as returned", owner, "update public.found_items set status = 'returned' where id = $1", [p1]);
  t.check("a returned item is hidden from other students", (await ids(finder, "select id from public.found_items where id = $1", [p1])).length === 0);
  t.check("the poster still sees a returned item", (await ids(owner, "select id from public.found_items where id = $1", [p1])).length === 1);
  await ok("the poster can open it again", owner, "update public.found_items set status = 'open' where id = $1", [p1]);
  await no("another student cannot change the status", finder, "update public.found_items set status = 'returned' where id = $1", [p1]);
  await no("the poster cannot set the status to removed", owner, "update public.found_items set status = 'removed' where id = $1", [p1]);
  await no("the poster cannot change the name", owner, "update public.found_items set name = 'Other' where id = $1", [p1]);
  await no("the poster cannot move the photo", owner, "update public.found_items set photo_path = $2 where id = $1", [p1, photo(finder, "x")]);

  // --- rate limits ---
  const p2 = (await ok("the finder posts a found calculator", finder, ins, [finder, "found", "Calculator", "Lab 3 desk, Tuesday morning", photo(finder, "calc")])).rows[0].id;
  for (let i = 1; i <= 4; i++) await ok(`post ${i + 1} of 5 today is allowed`, finder, ins, [finder, "found", `Item ${i}`, "Near the canteen today", photo(finder, `i${i}`)]);
  await no("a sixth post in 24 hours is refused", finder, ins, [finder, "found", "Item 6", "Near the canteen today", photo(finder, "i6")]);

  // --- photos: a private bucket, owner-folder upload, read only for people who may see the post ---
  await t.admin("insert into storage.objects (bucket_id, name, owner) values ('found-photos', $1, $2)", [p1Path, owner]);
  await ok("the poster can upload a photo to their own folder", owner, "insert into storage.objects (bucket_id, name, owner) values ('found-photos', $1, $2)", [photo(owner, "new"), owner]);
  await no("nobody can upload a photo into someone else's folder", owner, "insert into storage.objects (bucket_id, name, owner) values ('found-photos', $1, $2)", [photo(finder, "x"), owner]);
  t.check("another student can see a photo of an open post", (await ids(other, "select id from storage.objects where bucket_id = 'found-photos' and name = $1", [p1Path])).length === 1);
  t.check("an unverified person cannot see the photo", (await ids(unver, "select id from storage.objects where bucket_id = 'found-photos' and name = $1", [p1Path])).length === 0);
  await t.admin("update public.found_items set status = 'returned' where id = $1", [p1]);
  t.check("once returned, other students cannot see the photo", (await ids(other, "select id from storage.objects where bucket_id = 'found-photos' and name = $1", [p1Path])).length === 0);
  t.check("the poster still sees their photo", (await ids(owner, "select id from storage.objects where bucket_id = 'found-photos' and name = $1", [p1Path])).length === 1);
  t.check("the bucket is private", (await one("select public from storage.buckets where id = 'found-photos'")).public === false);
  await t.admin("update public.found_items set status = 'open' where id = $1", [p1]);

  // --- reports and moderation ---
  await ok("a student can report a post", other, "insert into public.reports (reporter, kind, ref_id, reason) values ($1, 'found_item', $2, 'Looks like spam')", [other, p1]);
  const q = await t.as(admin, "select kind, ref_id, preview from public.report_queue() where ref_id = $1", [p1]);
  t.check("the moderator queue shows the report with the item", q.rows?.length === 1 && q.rows[0].preview?.includes("Blue water bottle"), JSON.stringify(q));
  const rep = (await one("select id from public.reports where ref_id = $1", [p1])).id;
  await ok("the moderator removes the reported post", admin, "select resolve_report($1, true, 'Spam')", [rep]);
  t.check("removing the report removes the post for students", (await ids(other, "select id from public.found_items where id = $1", [p1])).length === 0);
  t.check("the poster can no longer see it on the board", (await ids(owner, "select id from public.found_items where id = $1 and status <> 'removed'", [p1])).length === 0);
  t.check("admins still see the removed post", (await ids(admin, "select id from public.found_items where id = $1", [p1])).length === 1);
  await no("a student cannot run the moderator resolve", other, "select resolve_report($1, true, 'x')", [rep]);

  // --- deleting ---
  await no("another student cannot delete someone else's post", other, "delete from public.found_items where id = $1", [p2]);
  await ok("the poster can delete their own post", finder, "delete from public.found_items where id = $1", [p2]);
});
