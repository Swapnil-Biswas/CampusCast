import test from "node:test";
import assert from "node:assert/strict";
import { asksFee, chatOnly, companyKey, emailsIn, tooGood, trustLevel, trustScore } from "../../lib/internships/trust.js";

const NOW = Date.parse("2026-12-08T06:00:00Z");
const LONG = "You will build and test REST APIs in Node.js, write unit tests, review pull requests with the team and ship small features every week. ".repeat(3);
const board = {
  source: "greenhouse", source_url: "https://job-boards.greenhouse.io/groww/jobs/1", link: "https://job-boards.greenhouse.io/groww/jobs/1",
  title: "Backend Intern", organiser: "Groww", description: LONG, stipend_amount: 40000, duration: "6 months", deadline: null,
  posted_at: "2026-12-05T10:00:00Z",
};
const unstop = {
  source: "unstop", source_url: "https://unstop.com/internships/ppc-intern-1848288", link: "https://unstop.com/internships/ppc-intern-1848288",
  title: "PPC Intern", organiser: "ROI Boosters", description: LONG, stipend_amount: 12000, duration: "6 months", deadline: "2026-12-21",
  posted_at: "2026-12-07T15:00:00Z",
};
const by = (t) => Object.fromEntries(t.checks.map((c) => [c.key, c]));

test("the points add up to 100, and a perfect company-board listing scores 100", () => {
  const t = trustScore(board, { known: new Set([companyKey("Groww")]), nowMs: NOW });
  assert.equal(t.checks.reduce((n, c) => n + c.max, 0), 100);
  assert.equal(t.score, 100, JSON.stringify(t.checks.filter((c) => c.points < c.max)));
  assert.equal(t.level, "trusted");
  assert.deepEqual(t.flags, []);
});

test("every reason is named, with its points", () => {
  const t = trustScore(unstop, { nowMs: NOW });
  const c = by(t);
  assert.equal(c.source.points, 15);
  assert.match(c.source.label, /Unstop/);
  assert.equal(c.company.points, 0);
  assert.match(c.company.label, /new to CampusCast/);
  assert.equal(c.link.points, 15);
  assert.equal(c.contact.points, 0);
  assert.equal(c.stipend.points, 10);
  assert.equal(c.recent.points, 10);
  assert.equal(c.deadline.points, 5);
  assert.equal(t.score, 15 + 15 + 10 + 10 + 5 + 5 + 5);
  assert.equal(t.level, "check");
});

test("a known company adds 15", () => {
  assert.equal(trustScore(unstop, { known: new Set(["roi boosters"]), nowMs: NOW }).score - trustScore(unstop, { nowMs: NOW }).score, 15);
});

test("stipend: an amount 10, unpaid 5, not stated 0", () => {
  assert.equal(by(trustScore({ ...unstop, stipend_amount: 0 }, { nowMs: NOW })).stipend.points, 5);
  const none = by(trustScore({ ...unstop, stipend_amount: null }, { nowMs: NOW })).stipend;
  assert.equal(none.points, 0);
  assert.equal(none.label, "Stipend not stated");
});

test("how recent: 10 within 14 days, 5 within 30, 0 after", () => {
  const r = (d) => by(trustScore({ ...unstop, posted_at: d }, { nowMs: NOW })).recent.points;
  assert.equal(r("2026-11-25T06:00:00Z"), 10);
  assert.equal(r("2026-11-15T06:00:00Z"), 5);
  assert.equal(r("2026-10-01T06:00:00Z"), 0);
  assert.equal(r(null), 0);
});

test("a short link or a form scores no link points, and says so", () => {
  const c = by(trustScore({ ...unstop, link: "https://forms.gle/abc" }, { nowMs: NOW })).link;
  assert.equal(c.points, 0);
  assert.match(c.label, /forms\.gle/);
  const other = by(trustScore({ ...unstop, link: "https://randomjobs.example/apply" }, { nowMs: NOW })).link;
  assert.equal(other.points, 0);
  assert.match(other.label, /another website/);
});

test("a listing address that is not on the listing site loses the source points", () => {
  assert.equal(by(trustScore({ ...unstop, source_url: "https://unstop.com.evil.example/x" }, { nowMs: NOW })).source.points, 0);
});

test("a contact email that matches the company's website adds 10", () => {
  const c = by(trustScore({ ...unstop, website: "https://www.roiboosters.in", description: `${LONG} Write to hr@roiboosters.in` }, { nowMs: NOW })).contact;
  assert.equal(c.points, 10);
  assert.match(c.label, /hr@roiboosters\.in/);
});

test("a fee asked from the student: -40, and never above 30", () => {
  const t = trustScore({ ...board, description: `${LONG} A refundable security deposit of ₹2,000 is needed to confirm your seat.` }, { known: new Set(["groww"]), nowMs: NOW });
  assert.ok(t.flags.some((f) => f.key === "fee"));
  assert.ok(t.score <= 30);
  assert.equal(t.level, "low");
});

test("WhatsApp-only contact, a personal email and too-good promises are flagged", () => {
  const t = trustScore({ ...unstop, description: `${LONG} Apply on WhatsApp at +91 98765 43210. Mail hiringdesk@gmail.com. Guaranteed placement, no interview!` }, { nowMs: NOW });
  const keys = t.flags.map((f) => f.key).sort();
  assert.deepEqual(keys, ["chat", "personal_email", "too_good"]);
  assert.equal(t.level, "low");
});

test("the fee check does not trip on 'no fee' or a joining date", () => {
  assert.equal(asksFee("There is no registration fee for this internship."), false);
  assert.equal(asksFee("We never ask for any security deposit."), false);
  assert.equal(asksFee("Monthly stipend: ₹21,000 Joining: immediate"), false);
  assert.equal(asksFee("Pay ₹499 to book your slot"), true);
  assert.equal(asksFee("A training fee of ₹5,000 applies"), true);
  assert.equal(asksFee("₹999 registration fee"), true);
});

test("the WhatsApp check does not trip on marketing work", () => {
  assert.equal(chatOnly("Writing posts that work on Instagram and WhatsApp."), false);
  assert.equal(chatOnly("Message us on WhatsApp to apply"), true);
  assert.equal(chatOnly("Join https://t.me/somegroup"), true);
  assert.equal(chatOnly("WhatsApp number: +91 98765 43210"), true);
});

test("too good to be true", () => {
  assert.equal(tooGood("Earn ₹5,000 per day from home"), true);
  assert.equal(tooGood("A normal internship", 20000), false);
  assert.equal(tooGood("", 300000), true, "over ₹1.5 lakh a month for an intern");
});

test("emails are read from the text", () => {
  assert.deepEqual(emailsIn("Write to HR@Acme.in or careers@acme.in."), ["hr@acme.in", "careers@acme.in"]);
});

test("score bands: 75 trusted, 50 check, under 50 low", () => {
  assert.equal(trustLevel(75), "trusted");
  assert.equal(trustLevel(74), "check");
  assert.equal(trustLevel(50), "check");
  assert.equal(trustLevel(49), "low");
});

test("a company board shown on the company's own careers site counts as the company's own listing", () => {
  const rubrik = { ...board, organiser: "Rubrik", website: "https://www.rubrik.com",
    source_url: "https://www.rubrik.com/company/careers/departments/job.1?gh_jid=1", link: "https://www.rubrik.com/company/careers/departments/job.1?gh_jid=1" };
  const c = by(trustScore(rubrik, { nowMs: NOW }));
  assert.equal(c.source.points, 25);
  assert.equal(c.link.points, 15);
  assert.equal(c.link.ok, true);
  assert.equal(by(trustScore({ ...rubrik, website: null }, { nowMs: NOW })).source.points, 0, "without the website it cannot be confirmed");
});

test("Ashby boards are company boards too", () => {
  const ab = { ...board, source: "ashby", source_url: "https://jobs.ashbyhq.com/plane/x1", link: "https://jobs.ashbyhq.com/plane/x1/application" };
  const c = by(trustScore(ab, { nowMs: NOW }));
  assert.equal(c.source.points, 25);
  assert.equal(c.link.points, 15);
});
