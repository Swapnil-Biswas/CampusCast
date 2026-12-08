// The internship finder (dashboard-34). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage34.mjs dashboard-5-alerts.sql dashboard-16-research-internships.sql dashboard-17-opportunity-reading.sql dashboard-34-internship-finder.sql dashboard-34-internship-finder.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

const SQL34 = fs.readFileSync(new URL("../dashboard-34-internship-finder.sql", import.meta.url), "utf8");

await run("Stage 34: internship finder, trust score and admin review", async (t) => {
  const rawAdmin = t.admin.bind(t);
  t.admin = async (sql, params = []) => {
    await rawAdmin("select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true)");
    return rawAdmin(sql, params);
  };
  const adm = await t.user("admin", { role: "admin" });
  const stu = await t.user("student", {});
  const lead = await t.user("club lead", {});
  const club = (await t.admin("insert into public.clubs (name, slug) values ('ZZ Intern Club', 'zz-intern-club') returning id")).rows[0].id;
  await t.admin("insert into public.club_admins (club_id, user_id) values ($1, $2)", [club, lead]);
  await t.admin("insert into public.app_private (key, value) values ('job_secret', 'test-secret') on conflict (key) do update set value = excluded.value");

  const day = (n) => new Date(Date.now() + 5.5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const item = (over = {}) => ({ source: "unstop", source_id: "1848288", source_url: "https://unstop.com/internships/ppc-internship-1848288",
    title: "PPC Intern", organiser: "ROI Boosters", description: "Run Google Ads campaigns.", stipend_amount: 12000, duration: "6 months",
    work_mode: "remote", location: null, deadline: day(10), link: "https://unstop.com/internships/ppc-internship-1848288",
    posted_at: new Date().toISOString(), trust_score: 72, trust: { checks: [{ key: "source", ok: true, points: 15, label: "From Unstop" }], flags: [] }, ...over });
  const save = (who, secret, items) => t.as(who, "select public.internship_finder_save($1, $2::jsonb) n", [secret, JSON.stringify(items)]);
  const count = async (where, params = []) => (await t.admin(`select count(*)::int n from public.internships where ${where}`, params)).rows[0].n;

  // ---------- who may save ----------
  t.check("a wrong job secret is refused", !!(await save(null, "nope", [item()])).error);
  t.check("a student cannot save found internships", !!(await save(stu, "", [item()])).error);
  t.check("a club organiser cannot save found internships", !!(await save(lead, "", [item()])).error);
  const first = await save(null, "test-secret", [item(), item({ source_id: "old", title: "Closed already", deadline: day(-1) }),
    item({ source: "internshala", source_id: "9", title: "Not a source we read" }), item({ source_id: "short", title: "x" })]);
  t.check("the daily job (with the secret) saves an open one", first.rows?.[0]?.n === 1, JSON.stringify(first.error || first.rows));
  const row = (await t.admin("select * from public.internships where source = 'unstop' and source_id = '1848288'")).rows[0];
  t.check("it is saved as a draft with no author", row?.status === "draft" && row.author_id === null);
  t.check("its details, score and reasons are kept", Number(row?.stipend_amount) === 12000 && row.duration === "6 months" && row.work_mode === "remote"
    && row.trust_score === 72 && row.trust.checks[0].key === "source" && row.found_at && row.last_seen_at && row.posted_at);
  t.check("one whose deadline has passed is skipped", (await count("source_id = 'old'")) === 0);
  t.check("a site we do not read is refused", (await count("title = 'Not a source we read'")) === 0);
  t.check("one with too short a name is skipped", (await count("source_id = 'short'")) === 0);

  // ---------- duplicates ----------
  await t.admin("update public.internships set last_seen_at = now() - interval '2 days' where id = $1", [row.id]);
  t.check("saving the same listing again adds nothing", (await save(null, "test-secret", [item()])).rows[0].n === 0);
  t.check("but marks it as seen again", (await t.admin("select last_seen_at > now() - interval '1 minute' ok from public.internships where id = $1", [row.id])).rows[0].ok === true);
  t.check("the same role at the same company from another site is skipped",
    (await save(adm, "", [item({ source: "lever", source_id: "abc", title: "ppc intern", organiser: "roi boosters" })])).rows[0].n === 0);
  t.check("an admin may run the finder too",
    (await save(adm, "", [item({ source: "greenhouse", source_id: "5049076101", title: "Content Intern", organiser: "Groww", deadline: null,
      link: "https://job-boards.eu.greenhouse.io/groww/jobs/5049076101", source_url: "https://job-boards.eu.greenhouse.io/groww/jobs/5049076101" })])).rows[0].n === 1);
  t.check("a score outside 0 to 100 is kept inside it",
    (await save(null, "test-secret", [item({ source_id: "big", title: "Data Intern", trust_score: 140 })])).rows[0].n === 1
    && (await t.admin("select trust_score from public.internships where source_id = 'big'")).rows[0].trust_score === 100);
  t.check("an Ashby listing is saved, with the company's website",
    (await save(null, "test-secret", [item({ source: "ashby", source_id: "plane:1", title: "Frontend Intern", organiser: "Plane", website: "https://plane.so",
      link: "https://jobs.ashbyhq.com/plane/1/application", source_url: "https://jobs.ashbyhq.com/plane/1" })])).rows[0].n === 1
    && (await t.admin("select website from public.internships where source = 'ashby'")).rows[0].website === "https://plane.so");
  t.check("a website that is not a plain https address is dropped",
    (await save(null, "test-secret", [item({ source_id: "web", title: "QA Intern", website: "javascript:alert(1)" })])).rows[0].n === 1
    && (await t.admin("select website from public.internships where source_id = 'web'")).rows[0].website === null);
  t.check("an http (not https) link is dropped",
    (await save(null, "test-secret", [item({ source_id: "http", title: "Design Intern", link: "http://example.com/apply" })])).rows[0].n === 1
    && (await t.admin("select link from public.internships where source_id = 'http'")).rows[0].link === null);

  // ---------- the record of searches ----------
  t.check("a student cannot write the search record", !!(await t.as(stu, "select public.internship_finder_log('', 1, 1, '{}'::jsonb, 1)")).error);
  await t.as(null, "select public.internship_finder_log('test-secret', 300, 12, $1::jsonb, 21.5)", [JSON.stringify({ unstop: 290, lever: "error: down" })]);
  await t.as(adm, "select public.internship_finder_log('', 10, 0, '{}'::jsonb, 3)");
  const runs = (await t.as(adm, "select trigger, ran_by, report from public.internship_finder_runs order by id")).rows;
  t.check("the daily search and an admin's search are both recorded", runs.length === 2 && runs[0].trigger === "daily" && runs[0].ran_by === null
    && runs[0].report.unstop === 290 && runs[1].trigger === "admin" && runs[1].ran_by === adm);
  t.check("students cannot read the search record", (await t.as(stu, "select count(*)::int n from public.internship_finder_runs")).rows[0].n === 0);

  // ---------- the company list ----------
  t.check("the starting company list is there", (await t.admin("select count(*)::int n from public.internship_finder_companies")).rows[0].n >= 5);
  const boards = await t.as(null, "select public.internship_finder_boards('test-secret') b");
  t.check("the job reads the company list with the secret", Array.isArray(boards.rows?.[0]?.b) && boards.rows[0].b.some((b) => b.slug === "groww" && b.ats === "greenhouse"));
  t.check("not without it", !!(await t.as(null, "select public.internship_finder_boards('nope')")).error);
  t.check("a student cannot read the company list", (await t.as(stu, "select count(*)::int n from public.internship_finder_companies")).rows[0].n === 0);
  t.check("a student cannot add a company", !!(await t.as(stu, "insert into public.internship_finder_companies (ats, slug, name) values ('lever', 'evil', 'Evil')")).error);
  t.check("an admin adds a company", !(await t.as(adm, "insert into public.internship_finder_companies (ats, slug, name, added_by) values ('lever', 'zz-co', 'ZZ Co', $1)", [adm])).error);
  t.check("a bad board name is refused", !!(await t.as(adm, "insert into public.internship_finder_companies (ats, slug, name) values ('lever', 'Bad Slug!', 'Bad')")).error);
  t.check("only Greenhouse, Lever and Ashby boards", !!(await t.as(adm, "insert into public.internship_finder_companies (ats, slug, name) values ('workday', 'x', 'X')")).error);
  t.check("an admin removes a company", (await t.as(adm, "delete from public.internship_finder_companies where slug = 'zz-co' returning id")).rows.length === 1);
  t.check("the starting list has big tech, YC, startup and mid-sized companies",
    (await t.admin("select count(distinct kind)::int n from public.internship_finder_companies where kind in ('top', 'yc', 'startup', 'mid')")).rows[0].n === 4);
  t.check("Ashby boards can be added", !(await t.as(adm, "insert into public.internship_finder_companies (ats, slug, name, kind) values ('ashby', 'zz-ashby', 'ZZ Ashby', 'yc')")).error);
  t.check("a wrong company type is refused", !!(await t.as(adm, "insert into public.internship_finder_companies (ats, slug, name, kind) values ('lever', 'zz-kind', 'ZZ', 'unicorn')")).error);
  t.check("an admin changes a company's type", (await t.as(adm, "update public.internship_finder_companies set kind = 'mid' where slug = 'zz-ashby' returning id")).rows.length === 1);
  t.check("a student cannot", (await t.as(stu, "update public.internship_finder_companies set kind = 'top' where slug = 'zz-ashby' returning id")).rows?.length === 0);
  await t.as(adm, "delete from public.internship_finder_companies where ats = 'greenhouse' and slug = 'groww'");
  await rawAdmin(SQL34);
  t.check("running the file again does not bring back a company an admin removed",
    (await t.admin("select count(*)::int n from public.internship_finder_companies where slug = 'groww'")).rows[0].n === 0
    && (await t.admin("select count(*)::int n from public.internship_finder_companies where slug = 'stripe'")).rows[0].n === 1);
  await t.as(adm, "insert into public.internship_finder_companies (ats, slug, name, kind) values ('greenhouse', 'groww', 'Groww', 'yc')");
  t.check("adding it again works, and it is no longer remembered as removed",
    (await t.admin("select count(*)::int n from public.internship_finder_companies_removed where slug = 'groww'")).rows[0].n === 0);

  // ---------- students never see drafts ----------
  t.check("students do not see found drafts", (await t.as(stu, "select count(*)::int n from public.internships where source is not null")).rows[0].n === 0);
  t.check("admins see them", (await t.as(adm, "select count(*)::int n from public.internships where source is not null")).rows[0].n >= 3);

  // ---------- nobody can pass a post off as found ----------
  t.check("an organiser cannot create a post marked as found",
    !!(await t.as(lead, "insert into public.internships (author_id, title, organiser, source, source_id) values ($1, 'Fake', 'Fake Co', 'unstop', 'fake')", [lead])).error);
  const own = (await t.as(lead, "insert into public.internships (author_id, title, organiser) values ($1, 'Club Intern', 'ZZ Intern Club') returning id", [lead])).rows[0].id;
  t.check("an organiser still writes their own post", !!own);
  const fake = await t.as(lead, "update public.internships set source = 'unstop', source_id = 'fake2' where id = $1 returning id", [own]);
  t.check("and cannot mark it as found later", !!fake.error || fake.rows.length === 0);
  let noAuthor = null;
  try { await rawAdmin("savepoint na"); await rawAdmin("insert into public.internships (title, organiser) values ('No author', 'Co')"); } catch (e) { noAuthor = e; }
  await rawAdmin("rollback to savepoint na");
  t.check("a post by a person still needs an author", /internships_finder_check/.test(String(noAuthor?.message)));
  t.check("an organiser cannot edit a found draft", (await t.as(lead, "update public.internships set title = 'Mine now' where id = $1 returning id", [row.id])).rows?.length === 0);

  // ---------- discarding ----------
  const big = (await t.admin("select id from public.internships where source_id = 'big'")).rows[0].id;
  t.check("a student cannot discard", !!(await t.as(stu, "select public.internship_finder_discard(array[$1]::uuid[])", [big])).error);
  t.check("an admin discards it", (await t.as(adm, "select public.internship_finder_discard(array[$1]::uuid[]) n", [big])).rows[0].n === 1);
  t.check("a discarded listing is not added again", (await save(null, "test-secret", [item({ source_id: "big", title: "Data Intern" })])).rows[0].n === 0);
  t.check("discarding never removes a person's post", (await t.as(adm, "select public.internship_finder_discard(array[$1]::uuid[]) n", [own])).rows[0].n === 0);

  // ---------- publishing makes it visible ----------
  const pub = await t.as(adm, "update public.internships set status = 'published', published_at = now() where id = $1 returning id", [row.id]);
  t.check("an admin publishes a found draft", pub.rows?.length === 1, JSON.stringify(pub.error));
  t.check("once published, students see it", (await t.as(stu, "select count(*)::int n from public.internships where id = $1", [row.id])).rows[0].n === 1);

  // ---------- a company-board listing hides 3 days after it leaves the board ----------
  const gh = (await t.admin("select id from public.internships where source = 'greenhouse'")).rows[0].id;
  await t.as(adm, "update public.internships set status = 'published', published_at = now(), work_mode = 'onsite', location = 'Bengaluru' where id = $1", [gh]);
  const sees = async (who, id) => (await t.as(who, "select count(*)::int n from public.internships where id = $1", [id])).rows[0].n === 1;
  t.check("students see a company-board listing still on the board", await sees(stu, gh));
  await t.admin("update public.internships set last_seen_at = now() - interval '4 days' where id = $1", [gh]);
  t.check("students stop seeing it 3 days after it left the board", !(await sees(stu, gh)));
  t.check("it is not deleted, and admins still see it", await sees(adm, gh));
  await t.admin("update public.internships set last_seen_at = now() - interval '4 days' where id = $1", [row.id]);
  t.check("an Unstop listing follows its own deadline instead", await sees(stu, row.id));
});
