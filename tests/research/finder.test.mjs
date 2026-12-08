import test from "node:test";
import assert from "node:assert/strict";
import { allowed, robotsFor, rulesFor } from "../../lib/research/robots.js";
import { aroundKeyword, cycleYear, datesIn, deadlineIn, eligibilityIn, fundingIn, pageText, readProgramme } from "../../lib/research/pages.js";
import { fieldFor, findResearch, isResearchRole, readPage, researchFromAshby, researchFromGreenhouse, researchFromLever, scoreAll } from "../../lib/research/finder.js";

const NOW = Date.parse("2026-12-08T06:00:00Z");       // 8 December 2026, India
const JAN = Date.parse("2027-01-20T06:00:00Z");

// ---------- robots.txt ----------
test("robots.txt: our own group wins over *, the longest rule wins, and Allow wins a tie", () => {
  const txt = "User-agent: *\nDisallow: /admin/\nDisallow: /search\nAllow: /search/ok\n\nUser-agent: SomeBot\nUser-agent: CCBot\nDisallow: /";
  const r = rulesFor(txt);
  assert.equal(allowed(r, "/node/4"), true);
  assert.equal(allowed(r, "/admin/x"), false);
  assert.equal(allowed(r, "/search?q=a"), false);
  assert.equal(allowed(r, "/search/ok"), true);
  assert.equal(allowed(rulesFor("User-agent: CampusCast-ResearchFinder\nDisallow: /\n\nUser-agent: *\nAllow: /"), "/"), false);
  assert.equal(allowed(rulesFor("User-agent: *\nDisallow:"), "/anything"), true);
});

test("robots.txt: * and $ patterns", () => {
  const r = rulesFor("User-agent: *\nDisallow: /*.pdf$\nDisallow: /node/\nAllow: /core/*.css$");
  assert.equal(allowed(r, "/files/a.pdf"), false);
  assert.equal(allowed(r, "/files/a.pdf?x=1"), true);
  assert.equal(allowed(r, "/node/4"), false);
  assert.equal(allowed(r, "/core/x.css"), true);
});

test("robots.txt: a missing file allows all; a site that is down allows nothing", async () => {
  const fake = (status) => async () => new Response("", { status });
  assert.equal((await robotsFor(fake(404), "https://a.ac.in", "ua"))(new URL("https://a.ac.in/x")), true);
  assert.equal((await robotsFor(fake(503), "https://a.ac.in", "ua"))(new URL("https://a.ac.in/x")), false);
  assert.equal(await robotsFor(async () => { throw new Error("timeout"); }, "https://a.ac.in", "ua"), null);
});

// ---------- dates and programme pages ----------
test("dates in the ways Indian institutes write them", () => {
  const d = datesIn("Closing of Online Registration February 22, 2027. Last date 02.03.2027 (5 PM). Extended to 14th March, 2027 and 2027-04-01. Not 31 February 2027.");
  assert.deepEqual(d.map((x) => x.iso), ["2027-02-22", "2027-03-02", "2027-03-14", "2027-04-01"]);
});

test("the last day to apply is the date after 'last date', 'closing of registration'…, still ahead", () => {
  const text = "Opening of Online Registration February 02, 2027\nClosing of Online Registration February 22, 2027\nDate of reporting at IIT Campus 11 May, 2027";
  assert.equal(deadlineIn(text, JAN), "2027-02-22");
  assert.equal(deadlineIn("Last date: 2 March 2026", NOW), null);                     // passed
  assert.equal(deadlineIn("Reporting on 11 May 2027", NOW), null);                     // not a deadline
});

test("the cycle to look for: this year until September, next year from October", () => {
  assert.equal(cycleYear(NOW), 2027);
  assert.equal(cycleYear(Date.parse("2027-05-01T00:00:00Z")), 2027);
});

const SURGE_2027 = `<html><head><title>Important Dates | SURGE</title><meta name="description" content="SURGE: Students Undergraduate Research Graduate Excellence at IIT Kanpur."></head>
<body><nav>Home Menu 2019</nav><h2>SURGE-2027</h2><p>Non-IITK Indian students with CPI >= 6 are eligible to apply for summer internship at IIT Kanpur.</p>
<table><tr><td>Opening of Online Registration</td><td>February 02, 2027 (4:00 PM)</td></tr>
<tr><td>Closing of Online Registration</td><td>February 22, 2027</td></tr></table>
<p>The stipend is Rs. 12,500 per month for the duration of 8 weeks.</p>
<p>Registration Charges (payable at the time of registration) Rs. 750/- (Non refundable)</p><script>var x = "2019";</script></body></html>`;
const SURGE = { id: 1, name: "SURGE summer research programme", organiser: "IIT Kanpur", url: "https://surge.iitk.ac.in/node/4", keyword: null, kind: "institute" };

test("an official page with a new cycle becomes a draft with its date, eligibility and stipend", () => {
  const r = readProgramme(SURGE_2027, SURGE, JAN);
  assert.match(r.status, /^Open · apply by 22 Feb 2027/);
  const it = r.item;
  assert.equal(it.source, "page");
  assert.equal(it.source_id, "page:1:2027");
  assert.equal(it.title, "SURGE summer research programme 2027");
  assert.equal(it.deadline, "2027-02-22");
  assert.match(it.eligibility, /Non-IITK Indian students/);
  assert.equal(it.funding_note, "Rs. 12,500 per month");
  assert.equal(it.duration, "8 weeks");
  assert.match(it.description, /^SURGE: Students Undergraduate/);
  assert.match(it.description, /Registration Charges/);
  assert.equal(it.link, SURGE.url);
});

test("last year's page makes no draft", () => {
  const old = SURGE_2027.replace(/2027/g, "2026");
  assert.deepEqual(readProgramme(old, SURGE, NOW), { status: "No 2027 cycle open yet", item: null });
  assert.equal(readProgramme("<p>Applications are closed for this year.</p>", SURGE, NOW).status, "Applications closed");
});

test("'applications are invited' for this cycle with no date still makes a draft", () => {
  const r = readProgramme("<p>Applications are invited for the Research Fellows Program 2027. Graduates with a BE or BTech may apply.</p>", { ...SURGE, id: 7, name: "Research Fellows Program", organiser: "Microsoft Research India", kind: "company" }, NOW);
  assert.equal(r.status, "Open (no apply-by date found on the page)");
  assert.equal(r.item.deadline, null);
  assert.equal(r.item.source_id, "page:7:2027");
  assert.equal(r.item.field, "Computer science and AI");
});

test("a keyword narrows a busy page to the programme", () => {
  const html = "<p>Fellowship news: INSPIRE Faculty Fellowship 2025, last date 30 June 2027.</p><p>Science Academies Summer Research Fellowship Program 2027: last date 15 January 2027.</p>";
  assert.equal(aroundKeyword(pageText(html), "Nothing here"), null);
  const r = readProgramme(html, { ...SURGE, id: 6, keyword: "Summer Research Fellowship", kind: "academy" }, NOW);
  assert.equal(r.item.deadline, "2027-01-15");
  assert.match(readProgramme(html, { ...SURGE, keyword: "Nothing here" }, NOW).status, /not on the page/);
});

test("eligibility and funding are read only as the page writes them", () => {
  assert.equal(eligibilityIn("Nice campus. Food is good."), null);
  assert.equal(eligibilityIn("Lodging expenses will be borne by the participants."), null);
  assert.match(eligibilityIn("Third year BE students may apply."), /BE students/);
  assert.equal(fundingIn("A fellowship of ₹15,000/- per month is paid."), "₹15,000/- per month");
  assert.equal(fundingIn("No money."), null);
});

test("a programme's second page is read with the first, and robots.txt is checked for both", async () => {
  const HOME = "<p>Who Can Apply: Non-IITK Indian students. Undergraduate students from top engineering colleges.</p>";
  const DATES = "<table><tr><td>Closing of Online Registration</td><td>February 22, 2027</td></tr></table>";
  const asked = [];
  const fetchImpl = async (url) => { asked.push(url); const u = new URL(url);
    if (u.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /admin/", { status: 200 });
    return new Response(u.pathname === "/node/4" ? DATES : HOME, { status: 200, headers: { "content-type": "text/html" } }); };
  const r = await readPage(fetchImpl, { ...SURGE, url: "https://surge.iitk.ac.in/", also_url: "https://surge.iitk.ac.in/node/4" }, JAN, new Map());
  assert.equal(r.item.deadline, "2027-02-22");
  assert.match(r.item.eligibility, /Non-IITK/);
  assert.equal(asked.filter((u) => u.endsWith("/robots.txt")).length, 1, "one robots.txt per site");
});

// ---------- company research roles ----------
test("research roles for students are kept; senior, PhD and non-research roles are not", () => {
  for (const t of ["Research Intern", "Research Intern - Speech", "Applied Scientist Intern", "AI Resident", "Student Researcher", "Research Fellow"]) assert.equal(isResearchRole(t), true, t);
  for (const t of ["Senior Research Scientist", "PhD Research Intern", "Research Scientist", "Software Engineer Intern", "Regional Research Economist", "Postdoctoral Fellow"]) assert.equal(isResearchRole(t), false, t);
});

test("the research field is worked out from the title", () => {
  assert.equal(fieldFor("Research Intern, Speech"), "Machine learning and AI");
  assert.equal(fieldFor("Research Intern, Distributed Systems"), "Computer systems");
  assert.equal(fieldFor("Research Intern", "We build VLSI chips"), "Electronics and hardware");
  assert.equal(fieldFor("Research Intern"), "Computer science");
});

const board = { ats: "ashby", slug: "sarvam", name: "Sarvam AI" };
test("job boards: only roles in India or remote worldwide", () => {
  const a = researchFromAshby({ id: "1", title: "Research Intern, Speech", location: "Bengaluru", isRemote: false, jobUrl: "https://jobs.ashbyhq.com/sarvam/1",
    applyUrl: "https://jobs.ashbyhq.com/sarvam/1/application", descriptionPlain: "Work with our speech lab. Open to final year BTech students. Stipend of ₹60,000 per month.", publishedAt: "2026-12-01T00:00:00Z" }, board);
  assert.equal(a.source_id, "sarvam:1");
  assert.equal(a.field, "Machine learning and AI");
  assert.match(a.description, /^Where: Bengaluru/);
  assert.match(a.eligibility, /final year BTech/);
  assert.equal(a.funding_note, "₹60,000 per month");
  assert.equal(researchFromAshby({ id: "2", title: "Research Intern", location: "London", address: { postalAddress: { addressCountry: "United Kingdom" } } }, board), null);
  assert.equal(researchFromLever({ id: "3", text: "Research Intern", categories: { location: "Remote - US" }, workplaceType: "remote", country: "US" }, { slug: "x", name: "X" }), null);
  assert.ok(researchFromLever({ id: "4", text: "Research Intern", categories: { location: "Bangalore" }, country: "IN", hostedUrl: "https://jobs.lever.co/x/4" }, { slug: "x", name: "X" }));
  assert.equal(researchFromGreenhouse({ id: 5, title: "Software Intern", location: { name: "Bengaluru" } }, { slug: "g", name: "G" }), null);
});

test("finds are scored and duplicates dropped", () => {
  const it = readProgramme(SURGE_2027, SURGE, JAN).item;
  const list = scoreAll([it, { ...it, source_id: "page:1:dup" }], { nowMs: JAN });
  assert.equal(list.length, 1);
  assert.ok(list[0].trust_score >= 60, String(list[0].trust_score));
  assert.ok(list[0].trust.checks.length >= 8);
});

// ---------- the whole search, with a fake network ----------
test("findResearch reads robots.txt first, leaves refused pages alone and keeps only 60 and above", async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    const u = new URL(url);
    if (u.pathname === "/robots.txt") return new Response(u.host === "blocked.ac.in" ? "User-agent: *\nDisallow: /" : "User-agent: *\nDisallow: /admin/", { status: 200 });
    if (u.host === "surge.iitk.ac.in") return new Response(SURGE_2027, { status: 200, headers: { "content-type": "text/html" } });
    if (u.host === "bot.ac.in") return new Response("<html><head><title>Just a moment...</title></head></html>", { status: 200, headers: { "content-type": "text/html" } });
    if (u.host === "api.ashbyhq.com") return Response.json({ jobs: [{ id: "9", title: "Research Intern", location: "Bengaluru", jobUrl: "https://jobs.ashbyhq.com/sarvam/9", descriptionPlain: "Short." }] });
    return new Response("nope", { status: 500 });
  };
  const pages = [SURGE, { ...SURGE, id: 2, url: "https://blocked.ac.in/x" }, { ...SURGE, id: 3, url: "https://bot.ac.in/x" }];
  const { items, report } = await findResearch({ fetchImpl, nowMs: JAN, pages, boards: [board], known: new Set(["iit kanpur"]) });
  assert.equal(items.length, 1);
  assert.equal(items[0].source_id, "page:1:2027");
  assert.equal(items[0].page_name, undefined);
  assert.equal(report.pages, 1);
  assert.match(report.page_status.find((s) => s.id === 2).status, /robots\.txt/);
  assert.match(report.page_status.find((s) => s.id === 3).status, /bot check/);
  assert.equal(report.ashby, 1);
  assert.equal(report.below_cutoff, 1);                   // the thin Sarvam role scored under 60
  assert.ok(!seen.includes("https://blocked.ac.in/x"), "a page robots.txt forbids is never fetched");
});
