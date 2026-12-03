import test from "node:test";
import assert from "node:assert/strict";
import { RESEARCH_SPEC, filterResearch, researchFields, researchRules } from "../../lib/research/rules.js";
import { KINDS } from "../../lib/opportunities/kinds.js";
import { validatePost } from "../../lib/opportunities/core.js";

const NOW = new Date("2026-12-02T20:00:00Z"); // 3 December 2026 in India
const full = (over = {}) => ({
  title: "Edge AI for crop disease", field: "Machine learning", description: "Detect disease from leaf photos on low-cost devices.",
  mentor_name: "Dr Asha Rao, Professor", how_to_apply: "Email your CV and two lines on your interest.", deadline: "2026-12-20",
  link: "https://bmsit.in/research/edge-ai", ...over,
});
const posts = [
  { id: "a", ...full({ title: "Edge AI for crop disease", deadline: "2026-12-20" }) },
  { id: "b", ...full({ title: "Water quality sensing", field: "Environment", mentor_name: "Dr Ravi Kumar", deadline: "2026-12-01", description: "Sensors in lakes." }) },
  { id: "c", ...full({ title: "Public health dashboards", field: "Public health", deadline: "2026-12-03", description: "Today is the last day." }) },
];

test("a complete research post can be published", () => {
  const v = validatePost(KINDS.research, full(), { publish: true, now: NOW });
  assert.equal(v.ok, true, v.errors.join("; "));
});

test("the spec asks for every field the brief lists, and the link is optional", () => {
  const keys = RESEARCH_SPEC.map((f) => f.k);
  assert.deepEqual(keys, ["title", "organiser", "field", "description", "mentor_name", "eligibility", "funding_note", "how_to_apply", "deadline", "link"]);
  assert.equal(RESEARCH_SPEC.find((f) => f.k === "title").req, true);
  assert.equal(RESEARCH_SPEC.find((f) => f.k === "deadline").req, undefined, "a programme may have no fixed deadline");
});

test("publishing needs someone to ask and a way to apply; a deadline is optional", () => {
  const v = validatePost(KINDS.research, full({ mentor_name: "", organiser: "", how_to_apply: "  ", link: "", deadline: "" }), { publish: true, now: NOW });
  assert.equal(v.ok, false);
  assert.ok(v.errors.includes("Organiser or mentor is needed before publishing."));
  assert.ok(v.errors.includes("Add a link or how to apply before publishing."));
  assert.equal(validatePost(KINDS.research, full({ deadline: "" }), { publish: true, now: NOW }).ok, true, "no deadline is fine");
  assert.equal(validatePost(KINDS.research, full({ organiser: "", mentor_name: "Dr Ravi" }), { publish: true, now: NOW }).ok, true, "a mentor is enough");
  assert.equal(validatePost(KINDS.research, full({ link: "", how_to_apply: "Email the lab" }), { publish: true, now: NOW }).ok, true, "instructions are enough");
});

test("a deadline that has already passed cannot be published, but a draft can keep it", () => {
  const past = full({ deadline: "2026-11-30" });
  assert.match(validatePost(KINDS.research, past, { publish: true, now: NOW }).errors.join(), /already passed/);
  assert.equal(validatePost(KINDS.research, past, { publish: false, now: NOW }).ok, true);
  assert.equal(validatePost(KINDS.research, past, { publish: true, checkDate: false, now: NOW }).ok, true, "a live post can still be edited");
});

test("links must be https", () => {
  for (const link of ["http://bmsit.in/x", "javascript:alert(1)", "bmsit.in"]) {
    assert.equal(validatePost(KINDS.research, full({ link }), { publish: true, now: NOW }).ok, false, link);
  }
});

test("the rule function only checks dates when asked to", () => {
  assert.deepEqual(researchRules({ deadline: "2026-11-01" }, { checkDate: false, now: NOW }), []);
});

test("students see open posts by default, sorted as given, and can narrow them", () => {
  assert.deepEqual(filterResearch(posts, {}, NOW).map((p) => p.id), ["a", "c"], "the last day is still open; the passed one is hidden");
  assert.deepEqual(filterResearch([...posts, { id: "d", ...full({ deadline: null }) }], {}, NOW).map((p) => p.id), ["a", "c", "d"], "no fixed deadline counts as open");
  assert.deepEqual(filterResearch(posts, { state: "closed" }, NOW).map((p) => p.id), ["b"]);
  assert.deepEqual(filterResearch(posts, { state: "all" }, NOW).map((p) => p.id), ["a", "b", "c"]);
  assert.deepEqual(filterResearch(posts, { field: "Environment", state: "all" }, NOW).map((p) => p.id), ["b"]);
});

test("the search looks at title, field, description and mentor", () => {
  assert.deepEqual(filterResearch(posts, { q: "ravi", state: "all" }, NOW).map((p) => p.id), ["b"]);
  assert.deepEqual(filterResearch(posts, { q: "CROP", state: "all" }, NOW).map((p) => p.id), ["a"]);
  assert.deepEqual(filterResearch(posts, { q: "nothing like this" }, NOW), []);
});

test("the field list is unique and A to Z", () => {
  assert.deepEqual(researchFields([...posts, { field: "Environment" }, { field: null }]), ["Environment", "Machine learning", "Public health"]);
});
