import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCircular } from "../../lib/circulars/normalize.js";
import { planCircularApply } from "../../lib/circulars/plan.js";
import { publishIssues, validateCircular } from "../../lib/circulars/validate.js";
import { runCircularExtraction } from "../../lib/circulars/process.js";
import { CIRCULAR_TOOL } from "../../lib/circulars/task.js";
import { MAX_DATES } from "../../lib/circulars/kinds.js";

const NOW = new Date("2026-11-28T10:00:00+05:30");
const CSE = "Computer Science & Engineering", ECE = "Electronics & Communication Engineering";
const DEPTS = [{ name: CSE, code: "CSE" }, { name: ECE, code: "ECE" }];
const f = (value, over = {}) => ({ value, source: value === null ? "missing" : "explicit", confidence: value === null ? 0 : 0.95, pages: [1], evidence: "", ...over });
const raw = (over = {}) => {
  const values = {
    title: "Payment of examination fee", summary: "Pay the fee online.\nBring the receipt.", kind: "fees", refNumber: "BMSIT/CSE/2026/14",
    issuedOn: "2026-11-26", issuedBy: "Head of Department, CSE", departments: ["CSE"], years: [3, 2, 2, 9], sections: "A and B", urgency: "soon",
    deadline: "05/12/2026", eventDate: null, importantDates: [{ label: "Late fee starts", date: "06/12/2026" }, { label: "", date: "2026-12-07" }],
    instructions: ["Pay online", ""], link: "www.example.com/pay", isExamTimetable: false, listsStudents: false, ...over,
  };
  return { documentKind: "scanned", circular: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, f(v)])) };
};
const norm = (over, opts = {}) => normalizeCircular(raw(over), { departments: DEPTS, now: NOW, ...opts });

test("a circular is read, with Indian day-first dates", () => {
  const { result: r, fieldMeta } = norm();
  assert.equal(r.deadline, "2026-12-05T23:59:00+05:30");
  assert.equal(r.issuedOn, "2026-11-26");
  assert.deepEqual(r.departments, [CSE]);
  assert.deepEqual(r.years, [2, 3]);
  assert.equal(r.urgency, 2);
  assert.equal(r.summary, "Pay the fee online.\nBring the receipt.");
  assert.equal(r.link, "https://www.example.com/pay");
  assert.deepEqual(r.importantDates, [{ label: "Late fee starts", date: "2026-12-06", time: null }]);
  assert.deepEqual(r.instructions, ["Pay online"]);
  assert.equal(fieldMeta.title.needsReview, false);
  assert.equal(fieldMeta.urgency.needsReview, true);       // urgency is always confirmed by a person
  assert.equal(fieldMeta.deadline.needsReview, true);      // no time was printed
});

test("bad or invented values are dropped", () => {
  const { result: r } = norm({ kind: "secret", urgency: "now", link: "javascript:alert(1)", departments: ["Astrology"], deadline: "1999-01-01", importantDates: "none" });
  assert.equal(r.kind, null);
  assert.equal(r.urgency, null);                           // the AI can never ask for "Now"
  assert.equal(r.link, null);
  assert.deepEqual(r.departments, []);
  assert.equal(r.deadline, null);
  assert.deepEqual(r.importantDates, []);
});

test("student seat numbers are removed everywhere and flagged", () => {
  const out = norm({ summary: "Shortage: 1BY25AI282 and 1by24cs001.", instructions: ["1BY25AI282 meet the mentor"], importantDates: [{ label: "Viva of 1BY25AI282", date: "2026-12-06" }] });
  const all = JSON.stringify(out.result);
  assert.doesNotMatch(all, /1BY2\d/i);
  assert.equal(out.result.listsStudents, true);
  assert.ok(out.warnings.some((w) => w.code === "lists_students"));
});

test("an exam timetable is pointed to the exam module", () => assert.ok(norm({ isExamTimetable: true }).warnings.some((w) => w.code === "exam_timetable")));
test("long lists are capped", () => assert.equal(norm({ importantDates: Array.from({ length: 40 }, () => ({ label: "x", date: "2026-12-06" })) }).result.importantDates.length, MAX_DATES));
test("an answer in the wrong shape is refused", () => assert.equal(normalizeCircular({ nope: 1 }).ok, false));
test("every field the AI is asked for is required", () => {
  const c = CIRCULAR_TOOL.input_schema.properties.circular;
  assert.deepEqual(c.required, Object.keys(raw().circular));
});

test("the draft is filled once and never changes status or the chosen departments", () => {
  const draft = { audience_depts: [CSE], details: {} };
  const { patch, warnings } = planCircularApply(draft, norm({ departments: ["CSE", "ECE"] }), { extractionId: "x" });
  assert.equal("status" in patch, false);
  assert.equal("audience_depts" in patch, false);
  assert.ok(warnings.some((w) => w.code === "other_departments"));
  assert.deepEqual(patch.audience_years, [2, 3]);
  assert.equal(patch.details.extraction.autofilled, true);
  assert.equal(planCircularApply({ audience_depts: [CSE], details: patch.details }, norm(), {}).skip, true);
});

const form = (over = {}) => ({ title: "Fee payment", summary: "Pay it.", kind: "fees", depts: [CSE], years: [2], urgency: 2, deadline: "2026-12-05T17:00", eventAt: "", importantDates: [{ label: "", date: "", time: "" }], instructions: "One\n\nTwo", link: "", ...over });
const teacher = { allowed: [CSE] };

test("a teacher's form is accepted and cleaned", () => {
  const v = validateCircular(form(), teacher);
  assert.equal(v.ok, true, v.errors?.join());
  assert.deepEqual(v.patch.audience_depts, [CSE]);
  assert.deepEqual(v.details.instructions, ["One", "Two"]);
  assert.deepEqual(v.details.important_dates, []);
  assert.equal("status" in v.patch, false);
});

test("a teacher cannot widen the audience or use Now", () => {
  assert.equal(validateCircular(form({ depts: [CSE, ECE] }), teacher).ok, false);
  assert.equal(validateCircular(form({ allDepts: true }), teacher).ok, false);
  assert.equal(validateCircular(form({ depts: [] }), teacher).ok, false);
  assert.equal(validateCircular(form({ urgency: 0 }), teacher).ok, false);
  assert.equal(validateCircular(form({ urgency: 1 }), teacher).ok, true);
  assert.equal(validateCircular(form({ urgency: 0 }), { ...teacher, wasUrgency: 0 }).ok, true);   // an admin set it
  assert.equal(validateCircular(form({ allDepts: true, urgency: 0 }), { allowed: [CSE, ECE], isSuper: true, isAdmin: true }).patch.audience_depts, null);
});

test("bad typed values are refused with a message", () => {
  assert.equal(validateCircular(form({ link: "ftp://x" }), teacher).ok, false);
  assert.equal(validateCircular(form({ issuedOn: "2026-02-31" }), teacher).ok, false);
  assert.equal(validateCircular(form({ importantDates: [{ label: "x", date: "soon" }] }), teacher).ok, false);
});

test("publishing needs a title and a summary", () => {
  assert.equal(publishIssues({ title: "Untitled circular", summary: "" }).blocking.length, 2);
  assert.equal(publishIssues({ title: "Fee", summary: "Pay.", issued_by: "HOD" }).blocking.length, 0);
  assert.ok(publishIssues({ title: "List", summary: "1BY25AI282 must come" }).hints.some((h) => /USN/.test(h)));
});

// A tiny stand-in for the Supabase client, enough for one reading from start to finish.
function fakeSupabase({ status = "draft" } = {}) {
  const writes = [];
  const rows = {
    circular_extractions: { id: "e1", document_id: "d1" },
    circular_documents: { id: "d1", circular_id: "c1", storage_path: "u/f.png", original_filename: "c.png", page_count: null },
    circulars: { id: "c1", status, audience_depts: [CSE], details: {} },
    departments: DEPTS,
  };
  const from = (table) => {
    const q = {
      update: (patch) => { writes.push({ table, patch }); return q; },
      select: () => q, eq: () => q, or: () => q, order: () => q,
      single: async () => ({ data: rows[table] }), maybeSingle: async () => ({ data: rows[table] }),
      then: (ok) => ok({ data: rows[table], error: null }),
    };
    return q;
  };
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");
  return { writes, from, storage: { from: () => ({ download: async () => ({ data: new Blob([png]) }) }) } };
}
const answer = (body) => async () => ({ ok: true, status: 200, json: async () => body });
const gemini = (obj) => answer({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: "STOP" }], modelVersion: "test" });
const run = (supabase, fetchImpl) => runCircularExtraction({ supabase, extractionId: "e1", providers: [{ provider: "gemini", apiKey: "test", model: "test" }], fetchImpl, sleep: async () => {}, now: NOW });

test("a reading fills the draft and never publishes", async () => {
  const sb = fakeSupabase();
  const out = await run(sb, gemini(raw()));
  assert.equal(out.state, "completed", out.message);
  const filled = sb.writes.find((w) => w.table === "circulars");
  assert.equal(filled.patch.title, "Payment of examination fee");
  assert.equal("status" in filled.patch, false);
});

test("a published circular is never overwritten by a late reading", async () => {
  const sb = fakeSupabase({ status: "published" });
  await run(sb, gemini(raw()));
  assert.equal(sb.writes.some((w) => w.table === "circulars"), false);
});

test("a failed reading is recorded", async () => {
  const sb = fakeSupabase();
  const out = await run(sb, async () => ({ ok: false, status: 500, json: async () => ({}) }));
  assert.equal(out.state, "failed");
  assert.equal(sb.writes.at(-1).patch.status, "failed");
});
