import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

const SHA = (c) => c.repeat(64);
const CSE = "Computer Science & Engineering", ECE = "Electronics & Communication Engineering", ISE = "Information Science & Engineering";

await run("Stage 14: department circulars (posting rights, drafts, publishing, files, alerts)", async (t) => {
  // After a signed-in step the session claims linger inside the transaction; clear them before every admin statement.
  const rawAdmin = t.admin.bind(t);
  t.admin = async (sql, params = []) => {
    await rawAdmin("select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true)");
    return rawAdmin(sql, params);
  };

  const boss = await t.user("boss", { role: "super_admin" });
  const adm = await t.user("adm", { role: "admin", branch: ECE });
  const cse = await t.user("cseT", { year: 1 });
  const cse2 = await t.user("cseT2", { year: 1 });
  const ece = await t.user("eceT", { branch: ECE, year: 1 });
  const s2 = await t.user("s2", {});
  const s3 = await t.user("s3", { year: 3 });
  const e2 = await t.user("e2", { branch: ECE });
  const raw = await t.user("raw", { status: "unverified" });

  const grant = (by, u, depts) => t.as(by, "select public.set_circular_depts($1, $2)", [u, depts]);
  const mk = (u, { depts = [CSE], years = null, status = "draft", title = "Lab timings changed", summary = "Labs open at 9.", urgency = 2 } = {}) =>
    t.as(u, "insert into public.circulars (title, summary, audience_depts, audience_years, status, urgency) values ($1, $2, $3, $4, $5, $6) returning id", [title, summary, depts, years, status, urgency]);
  const set = (u, id, sql, params = []) => t.as(u, `update public.circulars set ${sql} where id = $1 returning id`, [id, ...params]);
  const changed = (r) => !r.error && r.rows.length === 1;
  const sees = async (u, id) => (await t.as(u, "select 1 from public.circulars where id = $1", [id])).rows.length === 1;
  const seesNotice = async (u, id) => (await t.as(u, "select 1 from public.announcements where id = $1", [id])).rows.length === 1;
  const row = async (id) => (await t.admin("select c.status, c.announcement_id ann, a.status astatus, a.title atitle, a.body, a.urgency, a.category, a.event_at from public.circulars c left join public.announcements a on a.id = c.announcement_id where c.id = $1", [id])).rows[0];
  const told = async (u, ann) => (await t.admin("select title from public.notifications where user_id = $1 and ref_id = $2", [u, ann])).rows.map((r) => r.title);

  // ---------- who may post ----------
  t.check("a teacher without the right cannot post", !!(await mk(cse)).error);
  t.check("only a super-admin can give the right", !!(await grant(adm, cse, [CSE])).error && !!(await grant(cse, cse, [CSE])).error);
  await t.as(cse, "update public.profiles set circular_depts = $2 where id = $1", [cse, [CSE]]);
  t.check("nobody can set the column on their own profile", (await t.admin("select cardinality(circular_depts) n from public.profiles where id = $1", [cse])).rows[0].n === 0);
  t.check("unknown departments are refused", !!(await grant(boss, cse, ["Astrology"])).error);
  t.check("an unverified person cannot be given it", !!(await grant(boss, raw, [CSE])).error);
  t.check("a super-admin gives it", !(await grant(boss, cse, [CSE])).error && !(await grant(boss, cse2, [CSE])).error && !(await grant(boss, ece, [ECE])).error);
  t.check("the teacher stays an ordinary account", (await t.admin("select role from public.profiles where id = $1", [cse])).rows[0].role === "student");
  const d = await mk(cse);
  t.check("now they can create a draft for their department", !d.error, d.error);
  const id = d.rows[0].id;
  t.check("not for another department", !!(await mk(cse, { depts: [ECE] })).error);
  t.check("not for theirs plus another", !!(await mk(cse, { depts: [CSE, ECE] })).error);
  t.check("not for the whole college", !!(await mk(cse, { depts: null })).error && !!(await mk(cse, { depts: [] })).error);
  t.check("a student cannot post", !!(await mk(s2)).error);
  t.check("an admin without the right cannot either", !!(await mk(adm)).error);
  t.check("a super-admin can post to everyone", !(await mk(boss, { depts: null })).error);
  t.check("a teacher cannot move it to another department", !!(await set(cse, id, "audience_depts = $2", [[ECE]])).error);
  t.check("posters get the audience size", (await t.as(cse, "select public.circular_audience_size($1, null) n", [[CSE]])).rows?.[0]?.n >= 4);
  t.check("students do not", !!(await t.as(s2, "select public.circular_audience_size($1, null)", [[CSE]])).error);

  // ---------- drafts are private ----------
  t.check("students do not see drafts", !(await sees(s2, id)));
  t.check("another department's teacher does not", !(await sees(ece, id)));
  t.check("an ordinary admin does not", !(await sees(adm, id)));
  t.check("colleagues in the department and the super-admin do", (await sees(cse2, id)) && (await sees(boss, id)));
  t.check("a draft has no announcement", (await row(id)).ann === null);

  // ---------- files and readings ----------
  const path = `${cse}/11111111-1111-1111-1111-111111111111.pdf`;
  const upload = (u, name) => t.as(u, "insert into storage.objects (bucket_id, name) values ('circular-files', $1)", [name]);
  const attach = (u, c, p, h) => t.as(u, "insert into public.circular_documents (circular_id, storage_path, original_filename, mime_type, size_bytes, sha256, uploaded_by) values ($1, $2, 'c.pdf', 'application/pdf', 10, $3, $4) returning id", [c, p, SHA(h), u]);
  const files = async (u) => (await t.as(u, "select 1 from storage.objects where bucket_id = 'circular-files'")).rows.length;
  t.check("a teacher uploads into their own folder", !(await upload(cse, path)).error);
  t.check("not into someone else's", !!(await upload(cse, `${ece}/x.pdf`)).error);
  t.check("a student cannot upload", !!(await upload(s2, `${s2}/x.pdf`)).error);
  const doc = await attach(cse, id, path, "a");
  t.check("the file can be attached", !doc.error, doc.error);
  t.check("another department cannot attach to it", !!(await attach(ece, id, `${ece}/y.pdf`, "b")).error);
  const own = (await mk(ece, { depts: [ECE] })).rows[0].id;
  t.check("nobody can attach somebody else's file", !!(await attach(ece, own, `${cse}/z.pdf`, "c")).error);
  const ex = await t.as(cse, "insert into public.circular_extractions (document_id) values ($1) returning id", [doc.rows[0].id]);
  t.check("the teacher can start a reading", !ex.error, ex.error);
  t.check("students cannot see readings", (await t.as(s2, "select 1 from public.circular_extractions")).rows.length === 0);
  t.check("students cannot see a draft's file", (await files(s2)) === 0 && (await t.as(s2, "select 1 from public.circular_documents")).rows.length === 0);
  const dup = async (u) => (await t.as(u, "select * from public.circular_find_duplicates($1)", [SHA("a")])).rows.length;
  t.check("duplicates are found for managers only", (await dup(cse)) === 1 && (await dup(ece)) === 0 && (await dup(s2)) === 0);

  // ---------- publishing ----------
  t.check("it cannot be published without a summary", !!(await set(cse, id, "status = 'published', summary = ''")).error);
  const pub = await set(cse, id, "status = 'published', audience_years = '{2}', ref_number = 'BMSIT/CSE/12', deadline_at = now() + interval '5 days'");
  t.check("the teacher publishes with no approval", changed(pub), pub.error);
  let r = await row(id);
  t.check("an announcement is made for it", r.astatus === "live" && r.category === "department" && r.atitle === "Lab timings changed" && /Ref: BMSIT\/CSE\/12/.test(r.body) && /Last date:/.test(r.body) && !!r.event_at, JSON.stringify(r));
  const ann = r.ann;
  t.check("the right year of the department sees it", (await sees(s2, id)) && (await seesNotice(s2, ann)));
  t.check("another year does not", !(await sees(s3, id)) && !(await seesNotice(s3, ann)));
  t.check("another department does not", !(await sees(e2, id)) && !(await sees(ece, id)));
  t.check("unverified people see nothing", !(await sees(raw, id)) && (await files(raw)) === 0);
  t.check("department colleagues and admins do", (await sees(cse2, id)) && (await sees(adm, id)));
  t.check("the audience gets the file, others do not", (await files(s2)) === 1 && (await files(s3)) === 0 && (await files(e2)) === 0);
  t.check("only the audience is notified", (await told(s2, ann)).length === 1 && (await told(s3, ann)).length === 0 && (await told(e2, ann)).length === 0 && (await told(cse, ann)).length === 0);
  t.check("students cannot edit it", !changed(await set(s2, id, "title = 'Hacked'")));
  t.check("a colleague can", changed(await set(cse2, id, "title = 'Lab timings revised'")));
  r = await row(id);
  t.check("the announcement follows, without a new alert", r.atitle === "Lab timings revised" && r.ann === ann && (await told(s2, ann)).length === 1);
  t.check("a published one cannot simply be deleted", (await t.as(cse, "delete from public.circulars where id = $1 returning id", [id])).rows.length === 0);
  await set(cse, id, "announcement_id = null");
  t.check("the link to the announcement cannot be changed", (await row(id)).ann === ann);

  // ---------- changes ----------
  await t.as(s2, "insert into public.reminders (user_id, kind, ref_id, title, remind_at) select $1, 'announcement', id, title, event_at - interval '1 day' from public.announcements where id = $2", [s2, ann]);
  await set(cse, id, "deadline_at = deadline_at + interval '2 days'");
  t.check("a new last date tells the audience again", (await told(s2, ann)).filter((x) => x.startsWith("Updated:")).length === 1);
  const rem = (await t.admin("select count(*)::int n, bool_and(r.remind_at = a.event_at - interval '1 day') ok from public.reminders r join public.announcements a on a.id = r.ref_id where r.ref_id = $1", [ann])).rows[0];
  t.check("and moves reminders", rem.n === 1 && rem.ok, JSON.stringify(rem));
  await set(cse, id, "audience_years = '{2,3}'");
  t.check("a newly added year is told", (await told(s3, ann)).join() === "Lab timings revised" && (await told(s2, ann)).length === 2);

  // ---------- withdraw, publish again, archive by an admin ----------
  t.check("the teacher withdraws it", changed(await set(cse, id, "status = 'withdrawn'")));
  r = await row(id);
  t.check("withdrawing hides it and drops reminders", r.astatus === "archived" && !(await sees(s2, id)) && (await files(s2)) === 0 && (await t.admin("select 1 from public.reminders where ref_id = $1", [ann])).rows.length === 0);
  await set(cse, id, "status = 'published'");
  r = await row(id);
  t.check("publishing again brings back the same announcement and alerts", r.astatus === "live" && r.ann === ann && (await told(s2, ann)).length === 3);
  await t.as(adm, "update public.announcements set status = 'archived' where id = $1", [ann]);
  t.check("an admin archiving the notice withdraws the circular", (await row(id)).status === "withdrawn");
  await set(cse, id, "status = 'published'");
  const gone = await t.as(adm, "delete from public.announcements where id = $1 returning id", [ann]);
  r = await row(id);
  t.check("so does deleting it", changed(gone) && r.status === "withdrawn" && r.ann === null, gone.error || JSON.stringify(r));
  await set(cse, id, "status = 'published'");
  r = await row(id);
  t.check("publishing again then makes a new one", r.astatus === "live" && !!r.ann && r.ann !== ann);

  // ---------- urgency ----------
  const today = await mk(cse, { status: "published", urgency: 1, title: "Class cancelled today" });
  t.check("a teacher can publish a Today circular", !today.error && (await row(today.rows[0].id)).urgency === 1, today.error);
  t.check("but not Now", !!(await mk(cse, { status: "published", urgency: 0 })).error && !!(await set(cse, today.rows[0].id, "urgency = 0")).error);
  t.check("the super-admin can", !(await mk(boss, { status: "published", urgency: 0 })).error);
  t.check("the urgency exception does not stay open", (await t.admin("select coalesce(current_setting('campuscast.circular', true), '') v")).rows[0].v !== "on");

  // ---------- delete and removed rights ----------
  const ann2 = (await row(today.rows[0].id)).ann;
  await set(cse, today.rows[0].id, "status = 'withdrawn'");
  const del = await t.as(cse, "delete from public.circulars where id = $1 returning id", [today.rows[0].id]);
  t.check("a withdrawn one can be deleted, with its announcement", changed(del) && (await t.admin("select 1 from public.announcements where id = $1", [ann2])).rows.length === 0, del.error);
  const del2 = await t.as(boss, "delete from public.circulars where id = $1 returning id", [id]);
  t.check("a super-admin can delete a published one", changed(del2), del2.error);
  await grant(boss, cse, []);
  t.check("removing the right stops posting and reading drafts", !!(await mk(cse)).error && !(await sees(cse, own)));
  await grant(boss, cse2, [CSE, ISE]);
  const two = await mk(cse2, { depts: [CSE, ISE], status: "published" });
  t.check("a teacher of two departments can post to both", !two.error, two.error);

  // ---------- safe to run again ----------
  const sql = fs.readFileSync(new URL("../dashboard-14-circulars.sql", import.meta.url), "utf8");
  let again = null;
  try { await t.admin(sql); } catch (er) { again = er.message; }
  t.check("the file can be run again", !again, again);
});
