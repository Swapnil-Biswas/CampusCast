import test from "node:test";
import assert from "node:assert/strict";
import { detailCount, enoughDetails, FORM_TOTAL, MIN_DETAILS, trustChecks, trustLevel } from "../../lib/hackathons/finder.js";

test("a found hackathon needs at least 10 of the form's 22 details", () => {
  assert.equal(FORM_TOTAL, 22);
  assert.equal(MIN_DETAILS, 10);
  const nine = { tagline: "x", location: "Pune", deadline: "2026-12-30T00:00:00Z", link: "https://unstop.com/x", fee_amount: 0, tracks: ["AI"], eligibility: "All", prize: "₹1L",
    details: { perks: ["Goodies"], rules: [], sponsors: [] } };
  assert.equal(detailCount(nine), 9);
  assert.equal(enoughDetails(nine), false);
  assert.equal(detailCount({ ...nine, contact_email: "a@b.in" }), 10);
  assert.equal(enoughDetails({ ...nine, contact_email: "a@b.in" }), true);
  assert.equal(detailCount({ ...nine, tracks: [], description: "" }), 8, "empty values do not count");
  assert.equal(detailCount({ ...nine, fee_amount: 0 }), 9, "a free entry (0) counts as stated");
});

const NOW = Date.parse("2026-12-08T06:00:00Z");
const base = {
  source: "unstop", source_url: "https://unstop.com/hackathons/dcc-1840666", link: "https://unstop.com/hackathons/dcc-1840666",
  organizer_name: "Jai Hind College, Mumbai", deadline: "2026-12-13T18:29:00Z", fee_amount: 0,
  details: { finder: { exact: ["deadline", "organizer_name"], linkOk: true } },
};
const by = (h) => Object.fromEntries(trustChecks(h, NOW).map((c) => [c.key, c]));

test("a listing with everything confirmed is trusted", () => {
  const c = trustChecks(base, NOW);
  assert.ok(c.every((x) => x.ok === true), JSON.stringify(c));
  assert.equal(trustLevel(c), "trusted");
});

test("each problem is named, and makes it 'check carefully'", () => {
  assert.equal(by({ ...base, organizer_name: "Listed on Unstop" }).organiser.ok, false);
  assert.equal(by({ ...base, source_url: "https://unstop.example.com/x" }).source.ok, false);
  assert.equal(by({ ...base, deadline: "2028-06-01T00:00:00Z" }).dates.ok, false);
  assert.equal(by({ ...base, details: { finder: { exact: ["deadline"], linkOk: false } } }).page.ok, false);
  const other = by({ ...base, link: "https://forms.gle/abc" }).link;
  assert.equal(other.ok, null);
  assert.match(other.label, /forms\.gle/);
  assert.equal(trustLevel(trustChecks({ ...base, link: "https://forms.gle/abc" }, NOW)), "check");
  for (const bad of [{ organizer_name: "Listed on Unstop" }, { deadline: "2028-06-01T00:00:00Z" }, { link: null }]) assert.equal(trustLevel(trustChecks({ ...base, ...bad }, NOW)), "check");
});

test("a link on the organiser's own website is fine", () => {
  const c = by({ ...base, website_url: "https://www.beachhack.in/", link: "https://beachhack.in/register" });
  assert.equal(c.link.ok, true);
});

test("an estimated deadline and a paid fee are pointed out", () => {
  const dp = by({ ...base, source: "devpost", source_url: "https://qnx.devpost.com/", link: "https://qnx.devpost.com/", details: { finder: { exact: [] } } });
  assert.equal(dp.deadline.ok, null);
  assert.match(dp.deadline.label, /estimated/);
  assert.equal(dp.page.ok, null);
  const fee = by({ ...base, fee_amount: 400 }).fee;
  assert.equal(fee.ok, null);
  assert.match(fee.label, /₹400/);
});
