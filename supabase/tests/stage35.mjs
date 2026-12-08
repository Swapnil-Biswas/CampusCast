// The research finder (dashboard-35). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage35.mjs dashboard-5-alerts.sql dashboard-16-research-internships.sql dashboard-17-opportunity-reading.sql dashboard-34-internship-finder.sql dashboard-35-research-finder.sql dashboard-35-research-finder.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

const SQL35 = fs.readFileSync(new URL("../dashboard-35-research-finder.sql", import.meta.url), "utf8");

await run("Stage 35: research finder, trust score of 60 and above, and admin review", async (t) => {
  const rawAdmin = t.admin.bind(t);
  t.admin = async (sql, params = []) => {
    await rawAdmin("select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true)");
    return rawAdmin(sql, params);
  };
  const adm = await t.user("admin", { role: "admin" });
  const stu = await t.user("student", {});
  const prof = await t.user("faculty", {});
  await t.admin("update public.profiles set person_type = 'faculty' where id = $1", [prof]);
  await t.admin("insert into public.app_private (key, value) values ('job_secret', 'test-secret') on conflict (key) do update set value = excluded.value");

  const day = (n) => new Date(Date.now() + 5.5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const item = (over = {}) => ({ source: "page", source_id: "page:1:2027", source_url: "https://surge.iitk.ac.in/node/4",
    title: "SURGE summer research programme 2027", organiser: "IIT Kanpur", field: "Engineering and science",
    description: "Summer research under IIT Kanpur faculty.", eligibility: "Non-IITK Indian students with CPI 6 and above.",
    funding_note: "Stipend stated on the page", deadline: day(40), link: "https://surge.iitk.ac.in/",
    how_to_apply: "Apply on the official programme page.", posted_at: new Date().toISOString(),
    trust_score: 90, trust: { checks: [{ key: "source", ok: true, points: 25, label: "Official IIT page" }], flags: [] }, ...over });
  const save = (who, secret, items) => t.as(who, "select public.research_finder_save($1, $2::jsonb) n", [secret, JSON.stringify(items)]);
  const count = async (where, params = []) => (await t.admin(`select count(*)::int n from public.research_posts where ${where}`, params)).rows[0].n;

  // ---------- who may save ----------
  t.check("a wrong job secret is refused", !!(await save(null, "nope", [item()])).error);
  t.check("a student cannot save finds", !!(await save(stu, "", [item()])).error);
  t.check("a faculty member cannot save finds", !!(await save(prof, "", [item()])).error);
  const first = await save(null, "test-secret", [item(),
    item({ source_id: "page:2:2027", title: "Scored 59", trust_score: 59 }),
    item({ source_id: "page:3:2026", title: "Closed already", deadline: day(-1) }),
    item({ source: "internshala", source_id: "x", title: "Not a source we read" }),
    item({ source_id: "short", title: "x" })]);
  t.check("the daily job (with the secret) saves one scoring 60 or above", first.rows?.[0]?.n === 1, JSON.stringify(first.error || first.rows));
  const row = (await t.admin("select * from public.research_posts where source = 'page' and source_id = 'page:1:2027'")).rows[0];
  t.check("it is saved as a draft with no author", row?.status === "draft" && row.author_id === null);
  t.check("its details, score and reasons are kept", row?.trust_score === 90 && row.trust.checks[0].key === "source"
    && row.eligibility.startsWith("Non-IITK") && row.field === "Engineering and science" && row.found_at && row.last_seen_at);
  t.check("one scoring under 60 is not kept at all", (await count("title = 'Scored 59'")) === 0);
  t.check("one whose deadline has passed is skipped", (await count("title = 'Closed already'")) === 0);
  t.check("a source we do not read is refused", (await count("title = 'Not a source we read'")) === 0);
  t.check("one with too short a title is skipped", (await count("source_id = 'short'")) === 0);

  // ---------- duplicates and later deadlines ----------
  await t.admin("update public.research_posts set last_seen_at = now() - interval '2 days' where id = $1", [row.id]);
  t.check("saving the same find again adds nothing", (await save(null, "test-secret", [item({ deadline: day(50) })])).rows[0].n === 0);
  const again = (await t.admin("select last_seen_at > now() - interval '1 minute' seen, deadline::text d from public.research_posts where id = $1", [row.id])).rows[0];
  t.check("but marks it as seen again, and takes the extended deadline", again.seen === true && again.d === day(50));
  t.check("the same title at the same organiser from another source is skipped",
    (await save(adm, "", [item({ source: "greenhouse", source_id: "iitk:1", title: "surge summer research programme 2027", organiser: "iit kanpur" })])).rows[0].n === 0);
  t.check("an admin may run the finder too",
    (await save(adm, "", [item({ source: "ashby", source_id: "sarvam:1", title: "Research Intern, Speech", organiser: "Sarvam AI", deadline: null,
      link: "https://jobs.ashbyhq.com/sarvam/1", source_url: "https://jobs.ashbyhq.com/sarvam/1" })])).rows[0].n === 1);
  t.check("a score above 100 is kept at 100",
    (await save(null, "test-secret", [item({ source_id: "page:9:2027", title: "SPARK 2027", organiser: "IIT Roorkee", trust_score: 140 })])).rows[0].n === 1
    && (await t.admin("select trust_score from public.research_posts where source_id = 'page:9:2027'")).rows[0].trust_score === 100);
  t.check("an http (not https) link is dropped",
    (await save(null, "test-secret", [item({ source_id: "page:10:2027", title: "Plain link", organiser: "IISc", link: "http://example.com" })])).rows[0].n === 1
    && (await t.admin("select link from public.research_posts where source_id = 'page:10:2027'")).rows[0].link === null);

  // ---------- the record of searches ----------
  t.check("a student cannot write the search record", !!(await t.as(stu, "select public.research_finder_log('', 1, 1, '{}'::jsonb, 1)")).error);
  await t.as(null, "select public.research_finder_log('test-secret', 4, 2, $1::jsonb, 9.5)", [JSON.stringify({ pages: 6, greenhouse: 0 })]);
  await t.as(adm, "select public.research_finder_log('', 1, 0, '{}'::jsonb, 3)");
  const runs = (await t.as(adm, "select trigger, ran_by, report from public.research_finder_runs order by id")).rows;
  t.check("the daily search and an admin's search are both recorded", runs.length === 2 && runs[0].trigger === "daily" && runs[0].ran_by === null
    && runs[0].report.pages === 6 && runs[1].trigger === "admin" && runs[1].ran_by === adm);
  t.check("students cannot read the search record", (await t.as(stu, "select count(*)::int n from public.research_finder_runs")).rows[0].n === 0);

  // ---------- the programme pages ----------
  t.check("the starting list of official pages is there", (await t.admin("select count(*)::int n from public.research_finder_pages")).rows[0].n >= 5);
  const src = await t.as(null, "select public.research_finder_sources('test-secret') s");
  t.check("the job reads the pages and the company boards with the secret", src.rows?.[0]?.s?.pages?.some((p) => p.url.includes("surge.iitk.ac.in"))
    && src.rows[0].s.boards.some((b) => b.slug === "sarvam" && b.ats === "ashby"), JSON.stringify(src.error));
  t.check("not without it", !!(await t.as(null, "select public.research_finder_sources('nope')")).error);
  t.check("a student cannot read the page list", (await t.as(stu, "select count(*)::int n from public.research_finder_pages")).rows[0].n === 0);
  t.check("a student cannot add a page", !!(await t.as(stu, "insert into public.research_finder_pages (name, organiser, url) values ('Evil', 'Evil', 'https://evil.example')")).error);
  t.check("an admin adds a page", !(await t.as(adm, "insert into public.research_finder_pages (name, organiser, url, added_by) values ('ZZ Programme', 'ZZ Institute', 'https://zz.ac.in/summer', $1)", [adm])).error);
  t.check("a page must be https", !!(await t.as(adm, "insert into public.research_finder_pages (name, organiser, url) values ('Plain', 'Plain', 'http://zz.ac.in')")).error);
  t.check("a wrong page kind is refused", !!(await t.as(adm, "insert into public.research_finder_pages (name, organiser, url, kind) values ('Kind', 'Kind', 'https://kind.ac.in', 'blog')")).error);
  t.check("an admin removes a page", (await t.as(adm, "delete from public.research_finder_pages where url = 'https://zz.ac.in/summer' returning id")).rows.length === 1);
  await t.as(adm, "delete from public.research_finder_pages where url = 'https://surge.iitk.ac.in/'");
  await rawAdmin(SQL35);
  t.check("running the file again does not bring back a page an admin removed",
    (await t.admin("select count(*)::int n from public.research_finder_pages where url = 'https://surge.iitk.ac.in/'")).rows[0].n === 0
    && (await t.admin("select count(*)::int n from public.research_finder_pages where url like 'https://mecheng.iisc.ac.in%'")).rows[0].n === 1);
  await t.as(adm, "insert into public.research_finder_pages (name, organiser, url) values ('SURGE summer research programme', 'IIT Kanpur', 'https://surge.iitk.ac.in/')");
  t.check("adding it again works, and it is no longer remembered as removed",
    (await t.admin("select count(*)::int n from public.research_finder_pages_removed where url = 'https://surge.iitk.ac.in/'")).rows[0].n === 0);

  // ---------- students never see drafts ----------
  t.check("students do not see found drafts", (await t.as(stu, "select count(*)::int n from public.research_posts where source is not null")).rows[0].n === 0);
  t.check("admins see them", (await t.as(adm, "select count(*)::int n from public.research_posts where source is not null")).rows[0].n >= 3);

  // ---------- nobody can pass a post off as found ----------
  t.check("faculty cannot create a post marked as found",
    !!(await t.as(prof, "insert into public.research_posts (author_id, title, source, source_id) values ($1, 'Fake', 'page', 'fake')", [prof])).error);
  const own = (await t.as(prof, "insert into public.research_posts (author_id, title, organiser) values ($1, 'My lab project', 'BMSIT') returning id", [prof])).rows[0].id;
  t.check("faculty still write their own post", !!own);
  const fake = await t.as(prof, "update public.research_posts set source = 'page', source_id = 'fake2' where id = $1 returning id", [own]);
  t.check("and cannot mark it as found later", !!fake.error || fake.rows.length === 0);
  t.check("faculty cannot edit a found draft", (await t.as(prof, "update public.research_posts set title = 'Mine now' where id = $1 returning id", [row.id])).rows?.length === 0);

  // ---------- publishing: only 60 and above ----------
  const pub = await t.as(adm, "update public.research_posts set status = 'published', published_at = now() where id = $1 returning id", [row.id]);
  t.check("an admin publishes a found draft scoring 60 or above", pub.rows?.length === 1, JSON.stringify(pub.error));
  t.check("once published, students see it", (await t.as(stu, "select count(*)::int n from public.research_posts where id = $1", [row.id])).rows[0].n === 1);
  const low = (await t.admin("select id from public.research_posts where source_id = 'page:10:2027'")).rows[0].id;
  await t.admin("update public.research_posts set trust_score = 50 where id = $1", [low]);
  const lowPub = await t.as(adm, "update public.research_posts set status = 'published', published_at = now() where id = $1 returning id", [low]);
  t.check("a find scoring under 60 cannot be published, even by an admin", !!lowPub.error && /60/.test(lowPub.error));
  t.check("a person's own post has no score and still publishes",
    (await t.as(prof, "update public.research_posts set status = 'published', published_at = now(), link = 'https://bmsit.ac.in' where id = $1 returning id", [own])).rows?.length === 1);

  // ---------- a company-board role hides 3 days after it leaves the board ----------
  const ab = (await t.admin("select id from public.research_posts where source = 'ashby'")).rows[0].id;
  await t.as(adm, "update public.research_posts set status = 'published', published_at = now() where id = $1", [ab]);
  const sees = async (who, id) => (await t.as(who, "select count(*)::int n from public.research_posts where id = $1", [id])).rows[0].n === 1;
  t.check("students see a company-board role still on the board", await sees(stu, ab));
  await t.admin("update public.research_posts set last_seen_at = now() - interval '4 days' where id = $1", [ab]);
  t.check("students stop seeing it 3 days after it left the board", !(await sees(stu, ab)));
  t.check("admins still see it", await sees(adm, ab));

  // ---------- unpublished finds expire ----------
  await save(null, "test-secret", [item({ source: "lever", source_id: "co:nodate", title: "Research Intern, Vision", organiser: "ZZ Labs", deadline: null }),
    item({ source: "lever", source_id: "co:fresh", title: "Research Intern, NLP", organiser: "ZZ Labs", deadline: null }),
    item({ source_id: "page:11:2027", title: "Dated programme", organiser: "IISc", deadline: day(3) })]);
  await t.admin("update public.research_posts set found_at = now() - interval '6 days' where source_id in ('co:nodate', 'page:11:2027')");
  await t.admin("update public.research_posts set found_at = now() - interval '3 days' where source_id = 'co:fresh'");
  await t.admin("update public.research_posts set deadline = $1 where id = $2", [day(-1), ab]);
  await save(null, "test-secret", []);
  t.check("an unpublished find with no date is deleted 5 days after it was found", (await count("source_id = 'co:nodate'")) === 0);
  t.check("one found 3 days ago stays for review", (await count("source_id = 'co:fresh'")) === 1);
  t.check("one with a future date stays until its date", (await count("source_id = 'page:11:2027'")) === 1);
  t.check("a published post is never deleted, even after its date", (await count("id = $1", [ab])) === 1);
  t.check("an expired find is not added again", (await save(null, "test-secret", [item({ source: "lever", source_id: "co:nodate", title: "Research Intern, Vision", organiser: "ZZ Labs", deadline: null })])).rows[0].n === 0);
  const dated = (await t.admin("select id from public.research_posts where source_id = 'page:11:2027'")).rows[0].id;
  await t.admin("update public.research_posts set deadline = $1 where id = $2", [day(-1), dated]);
  await save(null, "test-secret", []);
  t.check("an unpublished find is deleted once its date passes", (await count("id = $1", [dated])) === 0);

  // ---------- discarding ----------
  const fresh = (await t.admin("select id from public.research_posts where source_id = 'co:fresh'")).rows[0].id;
  t.check("a student cannot discard", !!(await t.as(stu, "select public.research_finder_discard(array[$1]::uuid[])", [fresh])).error);
  t.check("an admin discards it", (await t.as(adm, "select public.research_finder_discard(array[$1]::uuid[]) n", [fresh])).rows[0].n === 1);
  t.check("a discarded find is not added again", (await save(null, "test-secret", [item({ source: "lever", source_id: "co:fresh", title: "Research Intern, NLP", organiser: "ZZ Labs", deadline: null })])).rows[0].n === 0);
  t.check("discarding never removes a person's post", (await t.as(adm, "select public.research_finder_discard(array[$1]::uuid[]) n", [own])).rows[0].n === 0);
  let noAuthor = null;
  try { await rawAdmin("savepoint na"); await rawAdmin("insert into public.research_posts (title) values ('No author')"); } catch (e) { noAuthor = e; }
  await rawAdmin("rollback to savepoint na");
  t.check("a post by a person still needs an author", /research_finder_check/.test(String(noAuthor?.message)));
});
