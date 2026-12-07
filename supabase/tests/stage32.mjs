import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 32: hackathon finder, and hiding (not deleting) 24 hours after registration closes", async (t) => {
  const rawAdmin = t.admin.bind(t);
  t.admin = async (sql, params = []) => {
    await rawAdmin("select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true)");
    return rawAdmin(sql, params);
  };
  const adm = await t.user("admin", { role: "admin" });
  const stu = await t.user("student", {});
  await t.admin("insert into public.app_private (key, value) values ('job_secret', 'test-secret') on conflict (key) do update set value = excluded.value");

  const day = (n) => new Date(Date.now() + n * 864e5).toISOString();
  const item = (over = {}) => ({ source: "devfolio", source_id: "abc", source_url: "https://abc.devfolio.co/", title: "Hack Nexus 2027", mode: "offline",
    location: "Nagpur, India", organizer_name: "Listed on Devfolio", deadline: day(7), starts_at: day(20), ends_at: day(21), team_min: 2, team_max: 4,
    link: "https://abc.devfolio.co/", tracks: ["AI", "Web3"], ...over });
  const save = (who, secret, items) => (who ? t.as(who, "select public.hackathon_finder_save($1, $2::jsonb) n", [secret, JSON.stringify(items)])
    : t.as(null, "select public.hackathon_finder_save($1, $2::jsonb) n", [secret, JSON.stringify(items)]));

  // ---------- who may save ----------
  t.check("a wrong job secret is refused", !!(await save(null, "nope", [item()])).error);
  t.check("a student cannot save found hackathons", !!(await save(stu, "", [item()])).error);
  const first = await save(null, "test-secret", [item(), item({ source_id: "old", title: "Closed already", deadline: day(-1) }), item({ source: "devpost", source_id: "9", title: "x" })]);
  t.check("the daily job (with the secret) saves an open one", first.rows?.[0]?.n === 1);
  const h = (await t.admin("select * from public.hackathons where source = 'devfolio' and source_id = 'abc'")).rows[0];
  t.check("it is saved as a draft with no club", h?.status === "draft" && h.club_id === null);
  t.check("its details are kept", h?.team_min === 2 && h.location === "Nagpur, India" && h.tracks?.length === 2 && h.found_at !== null);
  t.check("one whose registration has closed is skipped", (await t.admin("select count(*)::int n from public.hackathons where source_id = 'old'")).rows[0].n === 0);
  t.check("one with too short a name is skipped", (await t.admin("select count(*)::int n from public.hackathons where source = 'devpost'")).rows[0].n === 0);

  t.check("saving the same listing again adds nothing", (await save(null, "test-secret", [item()])).rows[0].n === 0);
  t.check("a listing with the same name as one already here is skipped", (await save(adm, "", [item({ source: "devpost", source_id: "77", title: "hack nexus 2027" })])).rows[0].n === 0);
  t.check("an admin may run the finder too", (await save(adm, "", [item({ source: "hackerearth", source_id: "ctx", title: "ContextCon" })])).rows[0].n === 1);

  // ---------- every search is recorded ----------
  t.check("a student cannot write the search record", !!(await t.as(stu, "select public.hackathon_finder_log('', 1, 1, '{}'::jsonb, 1)")).error);
  await t.as(null, "select public.hackathon_finder_log('test-secret', 250, 12, $1::jsonb, 41.5)", [JSON.stringify({ unstop: 198, devpost: "error: down" })]);
  await t.as(adm, "select public.hackathon_finder_log('', 250, 0, '{}'::jsonb, 30)");
  const runs = (await t.as(adm, "select trigger, ran_by, found, added, report from public.hackathon_finder_runs order by id")).rows;
  t.check("the daily search and an admin's search are both recorded", runs.length === 2 && runs[0].trigger === "daily" && runs[0].ran_by === null && runs[0].report.unstop === 198 && runs[1].trigger === "admin" && runs[1].ran_by === adm);
  t.check("students cannot read the search record", (await t.as(stu, "select count(*)::int n from public.hackathon_finder_runs")).rows[0].n === 0);

  // ---------- Unstop and Hack4Hack, with their exact fee and prizes ----------
  const un = (await save(null, "test-secret", [item({ source: "unstop", source_id: "1840666", title: "DCC Hackathon 2026", fee_amount: 400, prize_amount: 100000,
    prize_breakdown: [{ label: "Winner", amount: 15000, note: "Trophy" }] }), item({ source: "hack4hack", source_id: "code-clash-2026-mfot", title: "Code Clash 2026", fee_amount: 0 })])).rows[0].n;
  const dcc = (await t.admin("select fee_amount, prize_amount, prize_breakdown from public.hackathons where source = 'unstop'")).rows[0];
  t.check("Unstop and Hack4Hack hackathons are saved", un === 2);
  t.check("their exact fee and prizes are kept", Number(dcc.fee_amount) === 400 && Number(dcc.prize_amount) === 100000 && dcc.prize_breakdown[0].label === "Winner");
  t.check("an unknown source is still refused", (await save(null, "test-secret", [item({ source: "hackculture", source_id: "z", title: "Some Program" })])).rows[0].n === 0);

  // ---------- the listing's words and exact values are kept ----------
  const kept = (await save(null, "test-secret", [item({ source_id: "rich", title: "Rich Hack", contact_email: "Team@College.in",
    finder: { text: "About: big hack", image: "https://assets.devfolio.co/c.png", sponsors: ["n8n"], exact: ["deadline"] } })])).rows[0].n;
  const rich = (await t.admin("select id, contact_email, details from public.hackathons where source_id = 'rich'")).rows[0];
  t.check("a found draft keeps the listing's text, picture, sponsors and exact fields", kept === 1 && rich.details.finder.text === "About: big hack" && rich.details.finder.image === "https://assets.devfolio.co/c.png" && rich.details.finder.sponsors[0] === "n8n" && rich.details.finder.exact[0] === "deadline");

  // ---------- filling in the details ----------
  const pending = async (who, secret) => (who ? t.as(who, "select public.hackathon_finder_pending($1, 10) p", [secret]) : t.as(null, "select public.hackathon_finder_pending($1, 10) p", [secret]));
  t.check("the waiting list needs the secret or an admin", !!(await pending(null, "nope")).error && !!(await pending(stu, "")).error);
  const waiting = (await pending(null, "test-secret")).rows[0].p;
  t.check("found drafts wait for their details", waiting.some((w) => w.id === rich.id));
  const fill = (who, secret, id, patch, details = {}, finder = {}) => t.as(who, "select public.hackathon_finder_fill($1, $2, $3::jsonb, $4::jsonb, $5::jsonb) ok",
    [secret, id, JSON.stringify(patch), JSON.stringify(details), JSON.stringify(finder)]);
  t.check("a student cannot fill one", !!(await fill(stu, "", rich.id, { eligibility: "x" })).error);
  const filled = await fill(null, "test-secret", rich.id, { eligibility: "Open to all students", fee_amount: 0, prize: "₹75,000", prize_amount: 75000,
    tracks: ["AI", "Health"], schedule: [{ at: day(20), title: "Opening" }], status: "published", club_id: null, source: "devpost", title: "Hijacked" },
    { perks: ["Certificates"], finder: { hacked: true } }, { filledAt: new Date().toISOString(), fieldMeta: { eligibility: { source: "explicit" } } });
  const after = (await t.admin("select * from public.hackathons where id = $1", [rich.id])).rows[0];
  t.check("the details are written", filled.rows?.[0]?.ok === true && after.eligibility === "Open to all students" && Number(after.fee_amount) === 0 && Number(after.prize_amount) === 75000 && after.tracks.length === 2 && after.schedule.length === 1);
  t.check("only the listed columns change: not the status, name or source", after.status === "draft" && after.title === "Rich Hack" && after.source === "devfolio");
  t.check("perks are added and the record of where it came from is kept", after.details.perks[0] === "Certificates" && after.details.finder.text === "About: big hack" && after.details.finder.filledAt && !after.details.finder.hacked);
  t.check("a filled draft no longer waits", !(await pending(null, "test-secret")).rows[0].p.some((w) => w.id === rich.id));
  const failedOnce = (await t.admin("select id from public.hackathons where source_id = 'abc'")).rows[0].id;
  for (let i = 1; i <= 3; i++) await fill(null, "test-secret", failedOnce, {}, {}, { attempts: i, error: "Too little text" });
  t.check("after 3 failed tries it stops waiting", !(await pending(adm, "")).rows[0].p.some((w) => w.id === failedOnce));
  const typed = (await t.admin("insert into public.hackathons (title, theme, mode, deadline, status) values ('Typed by a club', 'AI', 'online', now() + interval '5 days', 'draft') returning id")).rows[0].id;
  t.check("a hackathon a person posted is never touched", (await fill(null, "test-secret", typed, { eligibility: "x" })).rows[0].ok === false);

  // ---------- students never see the drafts ----------
  t.check("students do not see found drafts", (await t.as(stu, "select count(*)::int n from public.hackathons where source is not null")).rows[0].n === 0);

  // ---------- discarding ----------
  const ctx = (await t.admin("select id from public.hackathons where source_id = 'ctx'")).rows[0].id;
  t.check("a student cannot discard", !!(await t.as(stu, "select public.hackathon_finder_discard(array[$1]::uuid[])", [ctx])).error);
  t.check("an admin discards it", (await t.as(adm, "select public.hackathon_finder_discard(array[$1]::uuid[]) n", [ctx])).rows[0].n === 1);
  t.check("a discarded listing is not added again", (await save(null, "test-secret", [item({ source: "hackerearth", source_id: "ctx", title: "ContextCon" })])).rows[0].n === 0);

  // ---------- publishing makes it visible ----------
  await t.as(adm, "update public.hackathons set status = 'published' where id = $1", [h.id]);
  t.check("once published, students see it", (await t.as(stu, "select count(*)::int n from public.hackathons where id = $1", [h.id])).rows[0].n === 1);

  // ---------- 24 hours after registration closes, students stop seeing it; nothing is deleted ----------
  const recent = (await t.admin("insert into public.hackathons (title, theme, mode, deadline, starts_at) values ('Club hack closed 23h ago', 'AI', 'online', now() - interval '23 hours', now() + interval '3 days') returning id")).rows[0].id;
  const old = (await t.admin("insert into public.hackathons (title, theme, mode, deadline) values ('Club hack closed 25h ago', 'AI', 'online', now() - interval '25 hours') returning id")).rows[0].id;
  const sees = async (who, id) => (await t.as(who, "select count(*)::int n from public.hackathons where id = $1", [id])).rows[0].n === 1;
  t.check("students still see one that closed 23 hours ago", await sees(stu, recent));
  t.check("students no longer see one that closed 25 hours ago", !(await sees(stu, old)));
  t.check("it is not deleted: it stays in the database", (await t.admin("select count(*)::int n from public.hackathons where id = $1", [old])).rows[0].n === 1);
  t.check("admins still see it", await sees(adm, old));
  t.check("students still see the open one", await sees(stu, h.id));
  t.check("no removal job exists", (await t.admin("select count(*)::int n from pg_proc where proname = 'hackathons_expire'")).rows[0].n === 0);
});
