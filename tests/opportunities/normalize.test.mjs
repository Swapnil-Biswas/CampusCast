import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLink, normalizeOpportunities, pick } from "../../lib/opportunities/normalize.js";
import { OPPORTUNITY_TOOL } from "../../lib/opportunities/task.js";

const v = (value, source = "explicit", confidence = 0.9) => ({ value, source, confidence, pages: [], evidence: "" });

test("a value marked missing, or read with low confidence, is dropped", () => {
  assert.equal(pick(v("Google")), "Google");
  assert.equal(pick(v("Google", "missing", 0)), null);
  assert.equal(pick(v("Google", "explicit", 0.2)), null);
  assert.equal(pick(null), null);
});

test("links: bare addresses get https; anything that is not https is refused", () => {
  assert.equal(normalizeLink(v("jobs.nvidia.com")), "https://jobs.nvidia.com");
  assert.equal(normalizeLink(v("https://lnkd.in/gEPuuuDA")), "https://lnkd.in/gEPuuuDA");
  assert.equal(normalizeLink(v("lnkd.in/gEPuuuDA")), "https://lnkd.in/gEPuuuDA");
  assert.equal(normalizeLink(v("http://example.com")), null);
  assert.equal(normalizeLink(v("javascript:alert(1)")), null);
  assert.equal(normalizeLink(v(null)), null);
});

test("a poster listing programmes by name and link gives one draft per programme, with only what is printed", () => {
  const input = { items: [
    { kind: v("research"), title: v("Google Student Researcher Program"), organiser: v("Google"), description: v(null), link: v("https://lnkd.in/gEPuuuDA"), deadline: v(null), mentorName: v(null) },
    { kind: v("internship"), title: v("Amazon Student Internships"), organiser: v("Amazon"), link: v("https://lnkd.in/gmWx9rGf"), workMode: v(null), stipendAmount: v(null), deadline: v(null) },
  ] };
  const out = normalizeOpportunities(input);
  assert.equal(out.items.length, 2);
  assert.equal(out.items[0].kind, "research");
  assert.equal(out.items[0].values.title, "Google Student Researcher Program");
  assert.equal(out.items[0].values.deadline, null, "no deadline is invented");
  assert.equal("work_mode" in out.items[0].values, false, "research values carry research fields only");
  assert.equal(out.items[1].values.stipend_amount, null, "pay not printed stays empty");
  assert.equal(out.items[1].values.work_mode, null);
});

test("items without a clear title or type are skipped and say why", () => {
  const out = normalizeOpportunities({ items: [
    { kind: v("research"), title: v("") },
    { kind: v("other"), title: v("Hackathon") },
    { kind: v("internship"), title: v("Fine role") },
  ] });
  assert.equal(out.items.length, 1);
  assert.equal(out.skipped.length, 2);
  assert.match(out.skipped[0].reason, /title/);
  assert.match(out.skipped[1].reason, /research or an internship/);
});

test("dates, pay and work mode are checked; bad ones become empty", () => {
  const out = normalizeOpportunities({ items: [{
    kind: v("internship"), title: v("Data role"), deadline: v("2026-02-31"), stipendAmount: v(-5), workMode: v("home"), location: v("Pune"),
  }] });
  const val = out.items[0].values;
  assert.equal(val.deadline, null);
  assert.equal(val.stipend_amount, null);
  assert.equal(val.work_mode, null);
  assert.equal(val.location, "Pune");
  const ok = normalizeOpportunities({ items: [{ kind: v("internship"), title: v("Data role"), deadline: v("2026-12-30"), stipendAmount: v(15000.456) }] }).items[0].values;
  assert.equal(ok.deadline, "2026-12-30");
  assert.equal(ok.stipend_amount, 15000.46);
});

test("text is trimmed and capped; more than fifteen items are cut and reported", () => {
  const long = "x".repeat(500);
  const out = normalizeOpportunities({ items: [{ kind: v("research"), title: v("  Title here  "), description: v(long) }] });
  assert.equal(out.items[0].values.title, "Title here");
  assert.equal(out.items[0].values.description.length, 500);
  const many = { items: Array.from({ length: 17 }, (_, i) => ({ kind: v("research"), title: v(`Programme ${i}`) })) };
  const r = normalizeOpportunities(many);
  assert.equal(r.items.length, 15);
  assert.ok(r.skipped.some((s) => /first 15/.test(s.reason)));
});

test("the tool schema asks for a list of items and nothing else", () => {
  assert.deepEqual(OPPORTUNITY_TOOL.input_schema.required, ["items"]);
  assert.equal(OPPORTUNITY_TOOL.input_schema.properties.items.maxItems, 15);
});

import { storageProblem } from "../../lib/opportunities/read.js";
test("a failed poster save says what to do", () => {
  assert.match(storageProblem("Bucket not found"), /dashboard-17/);
  assert.match(storageProblem("new row violates row-level security policy"), /not allowed/);
  assert.match(storageProblem("disk full"), /Could not keep the file: disk full/);
});

import { REGISTRY } from "../../lib/opportunities/read.js";
import { KINDS as REGISTRY_KINDS } from "../../lib/opportunities/kinds.js";
test("every kind the reader can produce has a table to save into", () => {
  for (const k of ["research", "internship"]) {
    assert.ok(REGISTRY_KINDS[REGISTRY[k]], `${k} must map to a registered kind`);
    assert.ok(REGISTRY_KINDS[REGISTRY[k]].table, `${k} must have a table`);
  }
});
