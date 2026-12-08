import test from "node:test";
import assert from "node:assert/strict";
import { isTopHost, openToUs, researchTrust, siteOf, soldResearch } from "../../lib/research/trust.js";

const NOW = Date.parse("2027-01-20T06:00:00Z");
const page = (over = {}) => ({
  source: "page", source_url: "https://surge.iitk.ac.in/node/4", link: "https://surge.iitk.ac.in/", page_name: "SURGE",
  title: "SURGE summer research programme 2027", organiser: "IIT Kanpur",
  description: "Summer research under IIT Kanpur faculty mentors.", eligibility: "Non-IITK Indian students with CPI >= 6 are eligible.",
  funding_note: "Rs. 12,500 per month", deadline: "2027-02-22", posted_at: "2027-01-20T00:00:00Z", ...over,
});
const keyOf = (r, k) => r.checks.find((c) => c.key === k);

test("an official IIT programme page with everything stated scores 100", () => {
  const r = researchTrust(page(), { known: new Set(["iit kanpur"]), nowMs: NOW });
  assert.equal(r.score, 100);
  assert.equal(r.shown, true);
  assert.equal(r.flags.length, 0);
  assert.equal(r.checks.reduce((n, c) => n + c.max, 0), 100);
});

test("official hosts: IITs, IISc, IIITs, NITs and the academies are top; other .ac.in sites get less", () => {
  for (const h of ["surge.iitk.ac.in", "sfp.iitm.ac.in", "iisc.ac.in", "chemeng.iisc.ac.in", "ihub-data.iiit.ac.in", "nitk.ac.in", "insaindia.res.in", "spark.iitr.ac.in"]) assert.equal(isTopHost(h), true, h);
  for (const h of ["bmsit.ac.in", "example.com", "iitk.ac.in.evil.com"]) assert.equal(isTopHost(h), false, h);
  assert.equal(keyOf(researchTrust(page({ source_url: "https://bmsit.ac.in/r", link: "https://bmsit.ac.in/r" }), { nowMs: NOW }), "source").points, 18);
  assert.equal(keyOf(researchTrust(page({ source_url: "https://research-intern.example.com", link: "https://research-intern.example.com" }), { nowMs: NOW }), "source").points, 0);
  assert.equal(siteOf("surge.iitk.ac.in"), "iitk.ac.in");
  assert.equal(siteOf("research.adobe.com"), "adobe.com");
});

test("an apply link on another site, or a short link, loses its points", () => {
  assert.equal(keyOf(researchTrust(page({ link: "https://forms.gle/abc" }), { nowMs: NOW }), "link").points, 0);
  assert.equal(keyOf(researchTrust(page({ link: "https://randomforms.com/x" }), { nowMs: NOW }), "link").points, 0);
  assert.equal(keyOf(researchTrust(page({ link: "https://www.iitk.ac.in/apply" }), { nowMs: NOW }), "link").points, 15);
});

test("who can apply", () => {
  assert.equal(openToUs("Open to B.Tech students of any recognised institute."), true);
  assert.equal(openToUs("Third-year BE students may apply."), true);
  assert.equal(openToUs("Only for IIT Madras students."), false);
  assert.equal(openToUs("PhD students only."), false);
  assert.equal(openToUs("A great place to work."), null);
  assert.equal(openToUs("Boarding and lodging expenses will be borne by the participants."), null);
  const r = researchTrust(page({ eligibility: "Only for IIT Kanpur students." }), { nowMs: NOW });
  assert.ok(r.flags.some((f) => f.key === "not_eligible"));
  assert.ok(r.score < 60);
});

test("an official institute's own registration fee is shown, not treated as a scam", () => {
  const r = researchTrust(page({ description: "Registration Charges (payable at the time of registration) Rs. 750/- (Non refundable)" }), { known: new Set(["iit kanpur"]), nowMs: NOW });
  assert.deepEqual(r.flags.map((f) => f.key), ["fee_official"]);
  const noStipend = researchTrust(page({ funding_note: null, description: "Registration Charges (payable at the time of registration) Rs. 750/- (Non refundable)" }), { nowMs: NOW });
  assert.equal(noStipend.checks.find((c) => c.key === "funding").points, 0, "a fee is not a stipend");
  assert.equal(r.score, 90);
});

test("paid research sellers and pay-to-publish offers are capped at 30", () => {
  assert.equal(soldResearch("Guaranteed Scopus publication with every internship"), true);
  assert.equal(soldResearch("Programme fee of Rs 4999 includes a certificate"), true);
  assert.equal(soldResearch("We publish our research at top venues"), false);
  const seller = researchTrust(page({ source_url: "https://researchwala.in/x", link: "https://researchwala.in/x", organiser: "Research Wala",
    description: "Research internship with guaranteed Scopus publication. Registration fee of ₹2999. Apply via WhatsApp: +91 98765 43210. Mail researchwala@gmail.com" }), { nowMs: NOW });
  assert.ok(seller.score <= 30, String(seller.score));
  for (const k of ["fee", "sold", "chat", "personal_email"]) assert.ok(seller.flags.some((f) => f.key === k), k);
});

test("a company research role on its own board", () => {
  const role = { source: "ashby", source_url: "https://jobs.ashbyhq.com/sarvam/1", link: "https://jobs.ashbyhq.com/sarvam/1/application", title: "Research Intern, Speech",
    organiser: "Sarvam AI", description: "Work with our Speech Research Lab. Open to final year BTech students.", funding_note: "₹60,000 per month", deadline: null, posted_at: "2027-01-15T00:00:00Z" };
  const r = researchTrust(role, { known: new Set(["sarvam ai"]), nowMs: NOW });
  assert.equal(r.score, 95);                     // no apply-by date on a job board: 5 of 10
  assert.equal(keyOf(r, "deadline").points, 5);
  const thin = researchTrust({ ...role, description: "Short.", funding_note: null }, { nowMs: NOW });
  assert.ok(thin.score < 60, String(thin.score));
});

test("a programme with no apply-by date says it will be deleted after 5 days", () => {
  const r = researchTrust(page({ deadline: null }), { nowMs: NOW });
  assert.match(keyOf(r, "deadline").label, /deleted after 5 days/);
  assert.equal(r.score, 85);
});
