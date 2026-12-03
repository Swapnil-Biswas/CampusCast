import test from "node:test";
import assert from "node:assert/strict";
import { INTERNSHIP_SPEC, filterInternships, internshipRules, modeLabel, stipendLabel } from "../../lib/internships/rules.js";
import { KINDS } from "../../lib/opportunities/kinds.js";
import { validatePost } from "../../lib/opportunities/core.js";

const NOW = new Date("2026-12-02T20:00:00Z");
const full = (over = {}) => ({
  title: "Backend developer intern", organiser: "Acme Labs", description: "Build APIs for the scheduling team.", work_mode: "onsite", location: "Bengaluru",
  stipend_amount: "15000", stipend_note: "", duration: "6 weeks", eligibility: "Third-year CSE students", deadline: "2026-12-20",
  how_to_apply: "Apply on the careers page.", link: "https://acme.example/careers", ...over,
});
const posts = [
  { id: "a", ...full({ stipend_amount: "15000.00" }) },
  { id: "b", ...full({ title: "Data intern", organiser: "Coding Club", work_mode: "remote", location: null, stipend_amount: "0.00", deadline: "2026-11-20" }) },
  { id: "c", ...full({ title: "Design intern", organiser: "Studio", work_mode: "hybrid", location: "Pune", stipend_amount: null, deadline: "2026-12-30" }) },
];

test("a complete internship can be published, and remote roles need no location", () => {
  assert.equal(validatePost(KINDS.internships, full(), { publish: true, now: NOW }).ok, true);
  assert.equal(validatePost(KINDS.internships, full({ work_mode: "remote", location: "" }), { publish: true, now: NOW }).ok, true);
});

test("an on-site or hybrid role needs a location before it is published", () => {
  const v = validatePost(KINDS.internships, full({ location: "" }), { publish: true, now: NOW });
  assert.match(v.errors.join(), /Location is needed before publishing/);
  assert.equal(validatePost(KINDS.internships, full({ location: "" }), { publish: false, now: NOW }).ok, true, "a draft may wait");
});

test("publishing needs the role, the organiser, and a link or how to apply; duration and deadline are optional", () => {
  const v = validatePost(KINDS.internships, full({ title: "", organiser: "", link: "", how_to_apply: "" }), { publish: true, now: NOW });
  for (const label of ["Role", "Company or organiser"]) assert.ok(v.errors.some((e) => e.startsWith(label)), label);
  assert.ok(v.errors.includes("Add a link or how to apply before publishing."));
  assert.equal(validatePost(KINDS.internships, full({ duration: "", deadline: "" }), { publish: true, now: NOW }).ok, true);
});

test("the stipend is a plain amount: 0 is unpaid, empty is not stated, negatives are refused", () => {
  assert.equal(validatePost(KINDS.internships, full({ stipend_amount: "0" }), { publish: true, now: NOW }).patch.stipend_amount, 0);
  assert.equal(validatePost(KINDS.internships, full({ stipend_amount: "" }), { publish: true, now: NOW }).patch.stipend_amount, null);
  assert.equal(validatePost(KINDS.internships, full({ stipend_amount: "-5" }), { publish: true, now: NOW }).ok, false);
  assert.equal(validatePost(KINDS.internships, full({ stipend_amount: "12000.456" }), { publish: true, now: NOW }).patch.stipend_amount, 12000.46);
});

test("work mode must be one of the three choices", () => {
  assert.equal(validatePost(KINDS.internships, full({ work_mode: "home" }), { publish: false, now: NOW }).ok, false);
});

test("the stipend label never guesses", () => {
  assert.equal(stipendLabel({ stipend_amount: null }), "Stipend not stated");
  assert.equal(stipendLabel({ stipend_amount: "0.00" }), "Unpaid");
  assert.equal(stipendLabel({ stipend_amount: "15000.00", stipend_note: "Bonus after 3 months" }), "₹15,000 a month · Bonus after 3 months");
  assert.equal(modeLabel(null), "Not stated");
});

test("links must be https", () => {
  assert.equal(validatePost(KINDS.internships, full({ link: "http://acme.example" }), { publish: true, now: NOW }).ok, false);
});

test("a deadline that has passed cannot be published", () => {
  assert.match(validatePost(KINDS.internships, full({ deadline: "2026-11-01" }), { publish: true, now: NOW }).errors.join(), /already passed/);
  assert.deepEqual(internshipRules({ work_mode: "remote", link: "https://acme.example" }, { publish: true, checkDate: false, now: NOW }), []);
});

test("students can filter by work mode, pay and search text", () => {
  assert.deepEqual(filterInternships(posts, {}, NOW).map((p) => p.id), ["a", "c"]);
  assert.deepEqual(filterInternships(posts, { state: "all", mode: "remote" }, NOW).map((p) => p.id), ["b"]);
  assert.deepEqual(filterInternships(posts, { state: "all", pay: "paid" }, NOW).map((p) => p.id), ["a"]);
  assert.deepEqual(filterInternships(posts, { state: "all", pay: "unpaid" }, NOW).map((p) => p.id), ["b"]);
  assert.deepEqual(filterInternships(posts, { state: "all", pay: "unstated" }, NOW).map((p) => p.id), ["c"]);
  assert.deepEqual(filterInternships(posts, { state: "all", q: "studio" }, NOW).map((p) => p.id), ["c"]);
  assert.deepEqual(filterInternships(posts, { state: "closed" }, NOW).map((p) => p.id), ["b"]);
  assert.deepEqual(filterInternships([...posts, { id: "d", ...full({ deadline: null }) }], { state: "open" }, NOW).map((p) => p.id), ["a", "c", "d"]);
});

test("the form lists the work modes and the stipend in the right place", () => {
  assert.deepEqual(INTERNSHIP_SPEC.find((f) => f.k === "work_mode").options.map(([v]) => v), ["onsite", "remote", "hybrid"]);
  assert.equal(INTERNSHIP_SPEC.find((f) => f.k === "stipend_amount").t, "number");
});
