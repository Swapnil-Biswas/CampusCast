import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeNotice } from "../../lib/notices/normalize.js";
import { BRANCHES } from "../../lib/college.js";

const v = (value) => ({ value, source: "explicit", confidence: 0.9, pages: [1], evidence: "" });

test("a full answer fills every field", () => {
  const out = normalizeNotice({
    title: v("Mid-term exam schedule"), body: v("Exams start on 15 December."), category: v("exam"),
    departments: v([BRANCHES[0]]), years: v([2, 3]), eventDate: v("2026-12-15"), eventTime: v("09:30"),
  });
  assert.equal(out.title, "Mid-term exam schedule");
  assert.equal(out.category, "exam");
  assert.deepEqual(out.depts, [BRANCHES[0]]);
  assert.deepEqual(out.years, [2, 3]);
  assert.equal(out.eventAt, "2026-12-15T09:30");
  assert.equal(out.eventTimeGuessed, false);
});

test("unknown values are dropped, not guessed", () => {
  const out = normalizeNotice({
    title: v("Hi"), body: v(null), category: v("sports"), departments: v(["Not a branch"]), years: v([5, 0, 2]),
    eventDate: v("2026-02-31"), eventTime: v("25:00"),
  });
  assert.equal(out.title, "");
  assert.equal(out.body, "");
  assert.equal(out.category, "general");
  assert.deepEqual(out.depts, []);
  assert.deepEqual(out.years, [2]);
  assert.equal(out.eventAt, "");
});

test("a date without a time uses 9:00 and says so", () => {
  const out = normalizeNotice({ title: v("Workshop on Git"), body: v("Bring laptops."), eventDate: v("2026-12-20"), eventTime: v(null) });
  assert.equal(out.eventAt, "2026-12-20T09:00");
  assert.equal(out.eventTimeGuessed, true);
});

test("long text is cut to the form limits and control characters removed", () => {
  const out = normalizeNotice({ title: v("A".repeat(300)), body: v("Line\u0007 one\n\n\n\nLine two") });
  assert.equal(out.title.length, 140);
  assert.equal(out.body, "Line one\n\nLine two");
});

test("plain values without the wrapper also work, and an empty answer is safe", () => {
  assert.equal(normalizeNotice({ title: "Holiday notice", body: "College closed on Friday." }).title, "Holiday notice");
  const empty = normalizeNotice();
  assert.equal(empty.title, "");
  assert.equal(empty.category, "general");
});
