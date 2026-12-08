import test from "node:test";
import assert from "node:assert/strict";
import { branchesFor, durationIn, findInternships, fromAshby, fromGreenhouse, fromLever, fromUnstop, inIndia, isTechRole, istDate, placeOf, remoteWorldwide, scoreAll, unstopTime } from "../../lib/internships/finder.js";

const NOW = Date.parse("2026-12-08T06:00:00Z");

// The shape of Unstop's public feed (opportunity=internships), with made-up values.
const unstopItem = (over = {}) => ({
  id: 1848288, type: "jobs", subtype: "internships", visibility: "public", regn_open: 1, title: "Backend Developer Intern",
  seo_url: "https://unstop.com/internships/ppc-intern-roi-boosters-1848288", public_url: "internships/ppc-intern-roi-boosters-1848288",
  organisation: { name: "ROI Boosters" },
  details: "<p><strong>Work Type:</strong> Remote<br /><strong>Stipend:</strong> ₹12,000/month<br /><strong>Internship Duration:</strong> 6 Months</p><p>Build REST APIs in Node.js.</p>",
  jobDetail: { type: "wfh", paid_unpaid: "paid", pay_in: "monthly", min_salary: 12000, max_salary: 15000, not_disclosed: false, locations: ["Gurgaon"] },
  locations: [{ city: "Gurgaon" }],
  filters: [{ type: "eligible", name: "Engineering Students" }, { type: "eligible", name: "Undergraduate" }],
  regnRequirements: { end_regn_dt: "2026-12-22T00:00:00+05:30" },
  approved_date: "2026-12-07 20:28:35 GMT+0530",
  ...over,
});

test("an Unstop internship becomes a draft with its stipend, mode, duration and last day", () => {
  const d = fromUnstop(unstopItem(), NOW);
  assert.equal(d.source, "unstop");
  assert.equal(d.source_id, "1848288");
  assert.equal(d.organiser, "ROI Boosters");
  assert.equal(d.work_mode, "remote");
  assert.equal(d.location, "Remote (Gurgaon)");
  assert.equal(d.stipend_amount, 12000);
  assert.equal(d.stipend_note, "₹12,000 to ₹15,000 a month");
  assert.equal(d.duration, "6 months");
  assert.equal(d.deadline, "2026-12-21", "midnight on the 22nd means the 21st is the last day");
  assert.equal(d.link, "https://unstop.com/internships/ppc-intern-roi-boosters-1848288");
  assert.equal(d.posted_at, "2026-12-07T14:58:35.000Z");
  assert.match(d.eligibility, /Engineering Students/);
  assert.match(d.description, /REST APIs/);
});

test("Unstop: unpaid is 0, an undisclosed amount is not guessed, an office role keeps its city", () => {
  assert.equal(fromUnstop(unstopItem({ jobDetail: { type: "in_office", paid_unpaid: "unpaid", locations: ["Pune"] } }), NOW).stipend_amount, 0);
  const hidden = fromUnstop(unstopItem({ jobDetail: { type: "in_office", paid_unpaid: "paid", not_disclosed: true, locations: ["Pune"] }, locations: [] }), NOW);
  assert.equal(hidden.stipend_amount, null);
  assert.equal(hidden.stipend_note, "Paid (amount not stated)");
  assert.equal(hidden.work_mode, "onsite");
  assert.equal(hidden.location, "Pune");
});

test("Unstop: closed, private, not an internship, or not for engineering students are skipped", () => {
  assert.equal(fromUnstop(unstopItem({ regnRequirements: { end_regn_dt: "2026-12-01T00:00:00+05:30" } }), NOW), null);
  assert.equal(fromUnstop(unstopItem({ visibility: "private" }), NOW), null);
  assert.equal(fromUnstop(unstopItem({ regn_open: 0 }), NOW), null);
  assert.equal(fromUnstop(unstopItem({ type: "hackathons", subtype: "hackathons" }), NOW), null);
  assert.equal(fromUnstop(unstopItem({ filters: [{ type: "eligible", name: "Law" }, { type: "eligible", name: "Medical" }] }), NOW), null);
  assert.equal(fromUnstop(unstopItem({ title: "PPC Intern" }), NOW), null, "not a tech role");
  assert.equal(fromUnstop(unstopItem({ title: "Campus Ambassador Internship", workfunction: [{ name: "Software Development" }] }), NOW), null, "judged by the title, not the tags");
});

test("Greenhouse: interns in India (or remote) only, with the company's own link", () => {
  const board = { ats: "greenhouse", slug: "groww", name: "Groww" };
  const job = { id: 5049076101, title: "Software Engineer - Intern", location: { name: "Bengaluru, India" }, company_name: "Groww",
    absolute_url: "https://job-boards.eu.greenhouse.io/groww/jobs/5049076101", first_published: "2026-11-26T07:19:15-05:00",
    content: "&lt;p&gt;Write for our blog. Duration: 3 months&lt;/p&gt;" };
  const d = fromGreenhouse(job, board, NOW);
  assert.equal(d.source_id, "groww:5049076101");
  assert.equal(d.work_mode, "onsite");
  assert.equal(d.duration, "3 months");
  assert.equal(d.deadline, null);
  assert.match(d.description, /Write for our blog/);
  assert.equal(fromGreenhouse({ ...job, title: "Assistant Manager - Internal Audit" }, board, NOW), null, "'Internal' is not 'intern'");
  assert.equal(fromGreenhouse({ ...job, location: { name: "San Francisco, CA" } }, board, NOW), null);
  assert.equal(fromGreenhouse({ ...job, location: { name: "Remote" } }, board, NOW).work_mode, "remote");
  assert.equal(fromGreenhouse({ ...job, title: "Content - Intern" }, board, NOW), null, "not a tech role");
  assert.equal(d.website, null, "a job on Greenhouse itself has no separate website");
  const own = fromGreenhouse({ ...job, absolute_url: "https://www.rubrik.com/company/careers/departments/job.123?gh_jid=123" }, { ...board, name: "Rubrik" }, NOW);
  assert.equal(own.website, "https://www.rubrik.com", "a board shown on the company's own careers site gives its website");
  assert.equal(fromGreenhouse({ ...job, location: { name: "Remote, US" } }, board, NOW), null);
});

test("Lever: interns in India, with work mode and a monthly rupee stipend", () => {
  const board = { ats: "lever", slug: "paytm", name: "Paytm" };
  const p = { id: "abc", text: "Data Engineer Intern", country: "IN", workplaceType: "hybrid",
    categories: { commitment: "Internship", location: "Gurugram, Haryana", allLocations: ["Gurugram, Haryana"] },
    descriptionPlain: "Help the hiring team. Duration: 3 months", lists: [{ text: "What you will do", content: "<li>Screen profiles</li>" }],
    salaryRange: { currency: "INR", interval: "per-month-salary", min: 5000, max: 8000 },
    hostedUrl: "https://jobs.lever.co/paytm/abc", applyUrl: "https://jobs.lever.co/paytm/abc/apply", createdAt: Date.parse("2026-12-01T00:00:00Z") };
  const d = fromLever(p, board, NOW);
  assert.equal(d.source_id, "paytm:abc");
  assert.equal(d.organiser, "Paytm");
  assert.equal(d.work_mode, "hybrid");
  assert.equal(d.stipend_amount, 5000);
  assert.equal(d.duration, "3 months");
  assert.equal(d.link, "https://jobs.lever.co/paytm/abc/apply");
  assert.match(d.description, /Screen profiles/);
  assert.equal(fromLever({ ...p, text: "Senior Engineer", categories: { commitment: "Full time" } }, board, NOW), null);
  assert.equal(fromLever({ ...p, country: "US", categories: { ...p.categories, location: "New York", allLocations: [] } }, board, NOW), null);
  assert.equal(fromLever({ ...p, text: "Talent Acquisition Intern" }, board, NOW), null, "not a tech role");
  const anywhere = fromLever({ ...p, country: null, workplaceType: "remote", categories: { ...p.categories, location: "Remote", allLocations: ["Remote"] } }, board, NOW);
  assert.equal(anywhere.work_mode, "remote");
  assert.equal(fromLever({ ...p, country: "US", workplaceType: "remote", categories: { ...p.categories, location: "Remote - US", allLocations: ["Remote - US"] } }, board, NOW), null, "remote in the US only");
});

test("Ashby: tech interns in India or remote worldwide", () => {
  const board = { ats: "ashby", slug: "plane", name: "Plane" };
  const j = { id: "x1", title: "Frontend Engineer Intern", employmentType: "Intern", isListed: true, isRemote: false, workplaceType: "OnSite",
    location: "Bengaluru", address: { postalAddress: { addressCountry: "India", addressLocality: "Bengaluru" } }, secondaryLocations: [],
    publishedAt: "2026-12-01T10:00:00.000+00:00", jobUrl: "https://jobs.ashbyhq.com/plane/x1", applyUrl: "https://jobs.ashbyhq.com/plane/x1/application",
    descriptionPlain: "Build the editor in React. Duration: 6 months" };
  const d = fromAshby(j, board, NOW);
  assert.equal(d.source, "ashby");
  assert.equal(d.source_id, "plane:x1");
  assert.equal(d.work_mode, "onsite");
  assert.equal(d.duration, "6 months");
  assert.equal(d.link, "https://jobs.ashbyhq.com/plane/x1/application");
  const us = { ...j, isRemote: true, location: "San Francisco, California", address: { postalAddress: { addressCountry: "United States" } } };
  assert.equal(fromAshby(us, board, NOW), null, "remote-friendly but based in the US");
  const world = fromAshby({ ...j, isRemote: true, location: "Remote", address: null }, board, NOW);
  assert.equal(world.work_mode, "remote");
  assert.equal(fromAshby({ ...j, isListed: false }, board, NOW), null);
  assert.equal(fromAshby({ ...j, title: "Marketing Intern" }, board, NOW), null);
});

test("tech and engineering roles only", () => {
  for (const t of ["Software Engineer Intern", "SDE Intern", "Machine Learning Intern", "Data Science Internship", "Embedded Systems Intern", "VLSI Design Intern",
    "Mechanical Design Engineer Intern", "CAD Intern", "Robotics Intern", "Full Stack Developer Internship", "DevOps Intern", "Cyber Security Intern", "Graduate Engineer Trainee Internship", "AI Intern"]) {
    assert.equal(isTechRole(t), true, t);
  }
  for (const t of ["Talent Acquisition Intern", "Sales Intern", "Content Writing Intern", "Campus Ambassador", "Motion Graphics Designer", "Campus Networking",
    "Data Verification & Calling Executive Internship", "Outreach Internship - AI products", "Ai Video Creator & Editor Internship", "Finance Intern", "Business Development Intern", "Architect Internship"]) {
    assert.equal(isTechRole(t), false, t);
  }
});

test("which branches a role suits", () => {
  assert.deepEqual(branchesFor("Machine Learning Intern").slice(0, 2), ["AI/ML", "AI/DS"]);
  assert.ok(branchesFor("Backend Developer Intern").includes("CSE"));
  assert.ok(branchesFor("Backend Developer Intern").includes("CSBS"));
  assert.ok(branchesFor("Embedded Firmware Intern").includes("ECE"));
  assert.deepEqual(branchesFor("Mechanical Design Intern"), ["Mechanical"]);
  assert.ok(branchesFor("Robotics Intern").includes("Mechanical"));
  assert.deepEqual(branchesFor("Graduate Engineer Trainee"), ["All engineering branches"]);
});

test("where: India, or remote and open worldwide", () => {
  assert.equal(placeOf("Bengaluru, Karnataka"), "india");
  assert.equal(placeOf("Remote"), "remote");
  assert.equal(placeOf("Remote - Worldwide"), "remote");
  assert.equal(placeOf("Remote, US"), null);
  assert.equal(placeOf("Remote (EMEA)"), null);
  assert.equal(placeOf("London"), null);
  assert.equal(remoteWorldwide("Anywhere"), true);
});

test("small helpers", () => {
  assert.equal(durationIn("<strong>Internship Duration:</strong> 6 Months"), "6 months");
  assert.equal(durationIn("Duration - 8 to 10 weeks"), "8 to 10 weeks");
  assert.equal(durationIn("No duration given"), null);
  assert.equal(unstopTime("2026-12-07 20:28:35 GMT+0530"), "2026-12-07T14:58:35.000Z");
  assert.equal(istDate(Date.parse("2026-12-07T20:00:00Z")), "2026-12-08");
  assert.equal(inIndia("Bangalore, Karnataka"), true);
  assert.equal(inIndia("Berlin"), false);
});

test("scoreAll adds the score and reasons, drops the same role at the same company, best first", () => {
  const a = fromUnstop(unstopItem(), NOW);
  const b = { ...a, source_id: "2", trust_score: undefined };
  const c = fromUnstop(unstopItem({ id: 3, title: "Data Engineer Intern", details: "Pay ₹499 registration fee to apply." }), NOW);
  const out = scoreAll([a, b, c, null], { nowMs: NOW });
  assert.equal(out.length, 2);
  assert.ok(out[0].trust_score > out[1].trust_score);
  assert.ok(Array.isArray(out[0].trust.checks) && out[0].trust.checks.length === 9);
  assert.equal(out[1].trust.flags[0].key, "fee");
});

test("findInternships reads every source and one failing board does not stop the others", async () => {
  const fetchImpl = async (url) => {
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (url.includes("unstop.com")) return ok({ data: { data: [unstopItem()], last_page: 1 } });
    if (url.endsWith("/acme/jobs/1")) return ok({ id: 1, content: "&lt;p&gt;Build the payments API.&lt;/p&gt;" });
    if (url.includes("greenhouse.io")) return ok({ jobs: [{ id: 1, title: "Software Engineer Intern", location: { name: "Mumbai, India" }, absolute_url: "https://job-boards.greenhouse.io/acme/jobs/1" },
      { id: 2, title: "Sales Intern", location: { name: "Mumbai, India" } }] });
    if (url.includes("api.lever.co/v0/postings/broken")) return { ok: false, status: 404, json: async () => ({}) };
    return ok([]);
  };
  const { items, report } = await findInternships({ fetchImpl, nowMs: NOW, unstopPages: 1,
    boards: [{ ats: "greenhouse", slug: "acme", name: "Acme" }, { ats: "lever", slug: "broken", name: "Broken" }, { ats: "lever", slug: "Bad Slug", name: "x" }] });
  assert.equal(report.unstop, 1);
  assert.equal(report.greenhouse, 1);
  assert.equal(report.lever, "error: no board answered");
  assert.match(report.failed[0], /Broken/);
  assert.equal(items.length, 2);
  assert.ok(items.every((i) => typeof i.trust_score === "number"));
  assert.match(items.find((i) => i.source === "greenhouse").description, /payments API/, "the wanted Greenhouse job is read in full");
});

test("software automation and QA are software roles, not mechanical", () => {
  assert.ok(!branchesFor("Data Automation Internship").includes("Mechanical"));
  assert.ok(branchesFor("Data Automation Internship").includes("CSE"));
  assert.ok(branchesFor("Quality Assurance Internship").includes("CSE"));
  assert.ok(branchesFor("Industrial Automation Intern").includes("Mechanical"));
});
