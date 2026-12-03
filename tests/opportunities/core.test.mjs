import test from "node:test";
import assert from "node:assert/strict";
import { cleanText, daysLeft, fmtDay, isHttpsUrl, isOpen, isRealDate, istToday, validateFields, validatePost } from "../../lib/opportunities/core.js";
import { KINDS } from "../../lib/opportunities/kinds.js";

const NOW = new Date("2026-12-02T20:00:00Z"); // 3 December 2026, 01:30 in India

test("text is trimmed, control characters are dropped, empty means null", () => {
  assert.equal(cleanText("  Hello\u0007 world  "), "Hello world");
  assert.equal(cleanText("   "), null);
  assert.equal(cleanText("\u0001"), null);
  assert.equal(cleanText(undefined), null);
});

test("links must be https and a full address; empty is allowed", () => {
  assert.equal(isHttpsUrl("https://bmsit.in/apply"), true);
  assert.equal(isHttpsUrl(""), true);
  assert.equal(isHttpsUrl(null), true);
  for (const bad of ["http://bmsit.in", "javascript:alert(1)", "https://", "https://nodot", "ftp://bmsit.in", "https://bmsit.in/a b", "bmsit.in"]) {
    assert.equal(isHttpsUrl(bad), false, bad);
  }
  assert.equal(isHttpsUrl(`https://bmsit.in/${"a".repeat(600)}`), false);
});

test("dates must be real calendar dates in YYYY-MM-DD", () => {
  assert.equal(isRealDate("2026-02-28"), true);
  assert.equal(isRealDate("2028-02-29"), true);
  assert.equal(isRealDate("2026-02-31"), false);
  assert.equal(isRealDate("2026-13-01"), false);
  assert.equal(isRealDate("12/12/2026"), false);
  assert.equal(isRealDate(""), false);
});

test("today and open deadlines follow India time, not the server's clock", () => {
  assert.equal(istToday(NOW), "2026-12-03");
  assert.equal(isOpen("2026-12-03", NOW), true, "the last day stays open all day");
  assert.equal(isOpen("2026-12-02", NOW), false);
  assert.equal(isOpen(null, NOW), false);
  assert.equal(daysLeft("2026-12-10", NOW), 7);
  assert.equal(daysLeft("2026-12-03", NOW), 0);
  assert.equal(daysLeft("2026-11-30", NOW), -3);
});

test("a day is shown in India time", () => {
  assert.match(fmtDay("2026-12-10"), /10 Dec,? 2026/);
  assert.equal(fmtDay("not a date"), "");
});

test("drafts may leave fields empty; publishing names every missing required field", () => {
  const spec = [{ k: "title", t: "text", label: "Title", req: true, min: 3, max: 10 }, { k: "note", t: "text", label: "Note", max: 20 }];
  const draft = validateFields(spec, { title: "", note: "  " });
  assert.equal(draft.ok, true);
  assert.deepEqual(draft.patch, { title: null, note: null });
  const pub = validateFields(spec, { title: "" }, { publish: true });
  assert.deepEqual(pub.errors, ["Title is needed before publishing."]);
});

test("text length limits are enforced", () => {
  const spec = [{ k: "t", t: "text", label: "Title", min: 3, max: 10 }];
  assert.equal(validateFields(spec, { t: "ab" }).ok, false);
  assert.equal(validateFields(spec, { t: "abcdefghijk" }).ok, false);
  assert.deepEqual(validateFields(spec, { t: " abc " }).patch, { t: "abc" });
});

test("numbers, choices and dates are checked, numbers rounded to paise", () => {
  const spec = [
    { k: "n", t: "number", label: "Amount", min: 0, max: 100 },
    { k: "s", t: "select", label: "Mode", options: [["a", "A"]] },
    { k: "d", t: "date", label: "Day" },
    { k: "u", t: "url", label: "Link" },
  ];
  const good = validateFields(spec, { n: "12.346", s: "a", d: "2026-12-10", u: "https://bmsit.in" });
  assert.equal(good.ok, true);
  assert.deepEqual(good.patch, { n: 12.35, s: "a", d: "2026-12-10", u: "https://bmsit.in" });
  assert.equal(validateFields(spec, { n: "-1" }).ok, false);
  assert.equal(validateFields(spec, { n: "abc" }).ok, false);
  assert.equal(validateFields(spec, { s: "zzz" }).ok, false);
  assert.equal(validateFields(spec, { d: "2026-02-31" }).ok, false);
  assert.equal(validateFields(spec, { u: "http://bmsit.in" }).ok, false);
});

test("the kinds share the same validation entry point", () => {
  assert.equal(validatePost(KINDS.research, {}, { publish: false }).ok, true);
  assert.equal(validatePost(KINDS.internships, {}, { publish: true }).ok, false);
});
