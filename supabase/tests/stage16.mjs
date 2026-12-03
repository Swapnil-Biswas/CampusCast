// Research and internship posting rules (dashboard-16 and dashboard-17). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage16.mjs dashboard-16-research-internships.sql dashboard-17-opportunity-reading.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

const SQL16 = fs.readFileSync(new URL("../dashboard-16-research-internships.sql", import.meta.url), "utf8");
const SQL17 = fs.readFileSync(new URL("../dashboard-17-opportunity-reading.sql", import.meta.url), "utf8");

await run("Stage 16: research and internships", async (t) => {
  const ok = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !r.error, r.error); return r; };
  const no = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !!r.error || r.rowCount === 0, JSON.stringify(r.rows ?? r.error)); return r; };
  const one = async (sql, params) => (await t.admin(sql, params)).rows[0];
  const seeIds = async (who, sql, params) => (await t.as(who, sql, params)).rows.map((r) => r.id);

  // --- people ---
  const admin = await t.user("admin", { role: "admin" });
  const faculty = await t.user("faculty");
  await t.admin("update public.profiles set person_type = 'faculty' where id = $1", [faculty]);
  const faculty2 = await t.user("faculty two");
  await t.admin("update public.profiles set person_type = 'faculty' where id = $1", [faculty2]);
  const student = await t.user("student");
  const unver = await t.user("unverified", { status: "pending" });
  const lead = await t.user("club lead");
  const club = (await one("insert into public.clubs (name, slug) values ('ZZ Coding Club', 'zz-coding-club') returning id")).id;
  await t.admin("insert into public.club_admins (club_id, user_id) values ($1, $2)", [club, lead]);

  // --- who may post research: an admin or verified faculty ---
  const rIns = "insert into public.research_posts (author_id, status, title) values ($1, 'draft', $2) returning id";
  const rFac = (await ok("faculty can start a research draft", faculty, rIns, [faculty, "Edge AI for crops"])).rows[0].id;
  await ok("an admin can start a research draft", admin, rIns, [admin, "Admin draft"]);
  await no("a student cannot start a research draft", student, rIns, [student, "Student draft"]);
  await no("a club lead who is not faculty cannot start research", lead, rIns, [lead, "Lead draft"]);
  await no("an unverified person cannot start research", unver, rIns, [unver, "Unverified draft"]);
  await no("nobody can post research as someone else", faculty, rIns, [student, "Impersonation"]);
  t.check("can_post_research: faculty yes, student no",
    (await t.as(faculty, "select public.can_post_research() ok")).rows[0].ok === true && (await t.as(student, "select public.can_post_research() ok")).rows[0].ok === false);

  // --- research: drafts are private, published posts are for verified students ---
  t.check("the author sees their own draft", (await seeIds(faculty, "select id from public.research_posts where id = $1", [rFac])).length === 1);
  t.check("a student does not see a draft", (await seeIds(student, "select id from public.research_posts where id = $1", [rFac])).length === 0);
  t.check("another faculty member does not see it", (await seeIds(faculty2, "select id from public.research_posts where id = $1", [rFac])).length === 0);
  const rPub = (await t.admin(`insert into public.research_posts (author_id, status, title, field, description, mentor_name, how_to_apply, deadline, published_at, link)
    values ($1, 'published', 'Water sensing', 'Environment', 'Sensors in lakes.', 'Dr Ravi Kumar', 'Email the mentor.', '2099-01-01', now(), 'https://bmsit.in/water') returning id`, [faculty])).rows[0].id;
  t.check("a verified student sees a published research post", (await seeIds(student, "select id from public.research_posts where id = $1", [rPub])).length === 1);
  t.check("an unverified person does not see a published research post", (await seeIds(unver, "select id from public.research_posts where id = $1", [rPub])).length === 0);
  t.check("a student cannot see a research draft list", (await seeIds(student, "select id from public.research_posts where status = 'draft'")).length === 0);

  // --- research: publishing needs a complete post ---
  await no("a published research post with no mentor is refused", faculty,
    "insert into public.research_posts (author_id, status, title, field, description, how_to_apply, deadline, published_at) values ($1, 'published', 'Half', 'Field', 'Text', 'Apply', '2099-01-01', now())", [faculty]);
  await no("a published research post without published_at is refused", faculty,
    "insert into public.research_posts (author_id, status, title, field, description, mentor_name, how_to_apply, deadline) values ($1, 'published', 'Half', 'Field', 'Text', 'Mentor', 'Apply', '2099-01-01')", [faculty]);
  await no("a research link must be https", faculty,
    "insert into public.research_posts (author_id, status, title, link) values ($1, 'draft', 'Plain link', 'http://bmsit.in/x')", [faculty]);
  await no("a javascript: link is refused", faculty,
    "insert into public.research_posts (author_id, status, title, link) values ($1, 'draft', 'Script link', 'javascript:alert(1)')", [faculty]);
  await ok("an https research link is accepted", faculty,
    "insert into public.research_posts (author_id, status, title, link) values ($1, 'draft', 'Secure link', 'https://bmsit.in/x')", [faculty]);
  await no("the status must be draft or published", faculty,
    "insert into public.research_posts (author_id, status, title) values ($1, 'archived', 'Odd status')", [faculty]);

  // --- research: edits and deletes belong to the author (and admins) ---
  await ok("the author can edit their draft", faculty, "update public.research_posts set title = 'Edge AI for crop disease' where id = $1", [rFac]);
  await no("another faculty member cannot edit it", faculty2, "update public.research_posts set title = 'Taken' where id = $1", [rFac]);
  await no("a student cannot edit a published post", student, "update public.research_posts set title = 'Taken' where id = $1", [rPub]);
  await no("the author cannot hand a post to someone else", faculty, "update public.research_posts set author_id = $2 where id = $1", [rFac, faculty2]);
  await no("a student cannot delete a published post", student, "delete from public.research_posts where id = $1", [rPub]);
  await ok("the author can delete their own draft", faculty, "delete from public.research_posts where id = $1", [rFac]);

  // --- internships: admins and club organisers post; students browse ---
  const iIns = "insert into public.internships (author_id, status, title, organiser) values ($1, 'draft', $2, 'Coding Club') returning id";
  const iLead = (await ok("a club lead can start an internship draft", lead, iIns, [lead, "Backend intern"])).rows[0].id;
  await ok("an admin can start an internship draft", admin, iIns, [admin, "Admin intern"]);
  await no("a faculty member who leads no club cannot post an internship", faculty, iIns, [faculty, "Faculty intern"]);
  await no("a student cannot post an internship", student, iIns, [student, "Student intern"]);
  t.check("can_post_internships: club lead yes, student no",
    (await t.as(lead, "select public.can_post_internships() ok")).rows[0].ok === true && (await t.as(student, "select public.can_post_internships() ok")).rows[0].ok === false);
  t.check("the lead sees their draft, a student does not", (await seeIds(lead, "select id from public.internships where id = $1", [iLead])).length === 1
    && (await seeIds(student, "select id from public.internships where id = $1", [iLead])).length === 0);

  const iPub = (await t.admin(`insert into public.internships (author_id, status, title, organiser, description, work_mode, location, duration, deadline, how_to_apply, published_at, stipend_amount, link)
    values ($1, 'published', 'Data intern', 'Acme Labs', 'Clean data.', 'onsite', 'Bengaluru', '6 weeks', '2099-01-01', 'Apply online.', now(), 15000, 'https://acme.example/careers') returning id`, [lead])).rows[0].id;
  t.check("a verified student sees a published internship", (await seeIds(student, "select id from public.internships where id = $1", [iPub])).length === 1);
  t.check("an unverified person does not", (await seeIds(unver, "select id from public.internships where id = $1", [iPub])).length === 0);
  const base = "insert into public.internships (author_id, status, title, organiser, description, work_mode, location, duration, deadline, how_to_apply, published_at) values ($1, 'published', 'Intern', 'Org', 'Work', $2, $3, '6 weeks', '2099-01-01', 'Apply', now())";
  await no("an on-site internship with no location is refused", lead, base, [lead, "onsite", null]);
  await ok("a remote internship needs no location", lead, base, [lead, "remote", null]);
  await no("a published internship must say how the work is done", lead,
    "insert into public.internships (author_id, status, title, organiser, description, duration, deadline, how_to_apply, published_at) values ($1, 'published', 'Intern', 'Org', 'Work', '6 weeks', '2099-01-01', 'Apply', now())", [lead]);
  await no("a stipend cannot be negative", lead, "insert into public.internships (author_id, status, title, stipend_amount) values ($1, 'draft', 'Neg', -5)", [lead]);
  await no("an internship link must be https", lead, "insert into public.internships (author_id, status, title, link) values ($1, 'draft', 'Plain', 'http://acme.example')", [lead]);
  await no("a work mode must be a known choice", lead, "insert into public.internships (author_id, status, title, work_mode) values ($1, 'draft', 'Mode', 'home')", [lead]);
  await ok("an unpaid internship (stipend 0) is accepted", lead, "insert into public.internships (author_id, status, title, stipend_amount) values ($1, 'draft', 'Unpaid', 0)", [lead]);
  await no("another club lead's post cannot be edited", faculty, "update public.internships set title = 'Taken' where id = $1", [iPub]);
  await no("a student cannot edit an internship", student, "update public.internships set title = 'Taken' where id = $1", [iPub]);
  await no("a lead cannot give their post to someone else", lead, "update public.internships set author_id = $2 where id = $1", [iLead, faculty]);
  await no("a student cannot delete a published internship", student, "delete from public.internships where id = $1", [iPub]);

  // --- reading: programme lists may be published without a deadline or description, but never without a way to apply ---
  const listed = (await t.admin(`insert into public.research_posts (author_id, status, title, organiser, link, published_at)
    values ($1, 'published', 'Google Student Researcher Program', 'Google', 'https://lnkd.in/gEPuuuDA', now()) returning id`, [faculty])).rows[0].id;
  t.check("a programme with an organiser and a link needs no deadline or description", !!listed);
  await no("a published programme with no link and no instructions is refused", faculty,
    "insert into public.research_posts (author_id, status, title, organiser, published_at) values ($1, 'published', 'No way in', 'Google', now())", [faculty]);
  await no("a source link must be https", faculty,
    "insert into public.research_posts (author_id, status, title, source_url) values ($1, 'draft', 'Plain source', 'http://example.com/x')", [faculty]);
  await no("a source file must be a known type", faculty,
    "insert into public.research_posts (author_id, status, title, source_mime) values ($1, 'draft', 'Odd file', 'application/x-msdownload')", [faculty]);
  await ok("an internship read from a list can be published", lead,
    "insert into public.internships (author_id, status, title, organiser, work_mode, link, published_at) values ($1, 'published', 'Amazon intern', 'Amazon', 'remote', 'https://lnkd.in/gmWx9rGf', now())", [lead]);

  // --- the private poster: only its owner, admins, and students who can see a published post built from it ---
  const posterName = `${faculty}/poster-1.pdf`;
  await ok("a faculty member can keep a poster in their own folder", faculty,
    "insert into storage.objects (bucket_id, name, owner) values ('opportunity-files', $1, $2)", [posterName, faculty]);
  await no("nobody can keep a poster in someone else's folder", faculty,
    "insert into storage.objects (bucket_id, name, owner) values ('opportunity-files', $1, $2)", [`${student}/poster-2.pdf`, faculty]);
  await no("a student cannot keep a poster", student,
    "insert into storage.objects (bucket_id, name, owner) values ('opportunity-files', $1, $2)", [`${student}/poster-3.pdf`, student]);
  const posterDraft = await t.admin("insert into public.research_posts (author_id, status, title, source_path, source_mime) values ($1, 'draft', 'Draft from poster', $2, 'application/pdf') returning id", [faculty, posterName]);
  t.check("the poster of a draft is hidden from students", (await seeIds(student, "select name from storage.objects where bucket_id = 'opportunity-files' and name = $1", [posterName])).length === 0);
  await t.admin("update public.research_posts set status = 'published', published_at = now(), organiser = 'BMSIT', link = 'https://bmsit.in/p' where id = $1", [posterDraft.rows[0].id]);
  t.check("once published, a verified student can see the poster", (await seeIds(student, "select name from storage.objects where bucket_id = 'opportunity-files' and name = $1", [posterName])).length === 1);
  t.check("an unverified person still cannot see it", (await seeIds(unver, "select name from storage.objects where bucket_id = 'opportunity-files' and name = $1", [posterName])).length === 0);
  t.check("the bucket is private", (await one("select public from storage.buckets where id = 'opportunity-files'")).public === false);

  // --- the file can be run again: a second run changes nothing and fails nothing ---
  try { await t.admin(SQL16); await t.admin(SQL17); t.check("dashboard-16 and -17 run a second time without error", true); }
  catch (e) { t.check("dashboard-16 and -17 run a second time without error", false, e.message); }
});
