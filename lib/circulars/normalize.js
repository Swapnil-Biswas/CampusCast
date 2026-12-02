import { REVIEW_CONFIDENCE, SOURCES } from "../exams/constants.js";
import { clean, matchDepartment } from "../exams/normalize.js";
import { cleanUrl, parseDateTime } from "../hackathons/normalize.js";
import { DATE_LABEL_MAX, KINDS, MAX_DATES, MAX_POINTS, MAX_SUMMARY, POINT_MAX, USN_PATTERN } from "./kinds.js";

// Turns the AI's answer about a circular into what CampusCast stores. Nothing the model says is trusted blindly:
// dates, links, departments and years are re-checked, strings are capped, unknown keys are dropped, student seat
// numbers are removed, and anything doubtful is left empty or flagged for the teacher to check.

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const empty = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const URGENCY_BY_WORD = { today: 1, soon: 2, fyi: 3 };

function readField(obj, name) {
  const f = isObj(obj) ? obj[name] : null;
  const value = isObj(f) ? f.value : null;
  let source = isObj(f) && SOURCES.includes(f.source) ? f.source : empty(value) ? "missing" : "inferred";
  if (empty(value)) source = "missing";
  else if (source === "missing") source = "inferred";
  return {
    value: empty(value) ? null : value, source,
    confidence: empty(value) ? 0 : Math.min(1, Math.max(0, Number.isFinite(f.confidence) ? f.confidence : 0.5)),
    pages: isObj(f) && Array.isArray(f.pages) ? f.pages.filter((p) => Number.isInteger(p) && p >= 1 && p <= 5000).slice(0, 20) : [],
    evidence: isObj(f) ? clean(f.evidence, 240) : "",
  };
}

// A year that is far off is almost always a misread digit.
const inRange = (iso, now) => { const t = new Date(iso).getTime(), n = now.getTime(); return t >= n - 2 * 365 * 864e5 && t <= n + 3 * 365 * 864e5; };

/**
 * @param raw  the tool input returned by the model
 * @returns { ok: true, result, fieldMeta, warnings, requiresReview } | { ok: false, error }
 */
export function normalizeCircular(raw, { departments = [], filename = null, pageCount = null, now = new Date(), qrLinks = [] } = {}) {
  if (!isObj(raw) || !isObj(raw.circular)) return { ok: false, error: "The AI did not return a circular in the expected format." };
  const w = raw.circular;
  const warnings = [];
  const warn = (f, code, message) => warnings.push({ field: f, code, message });
  const fieldMeta = {};
  let removed = false;
  const scrub = (s) => s.replace(USN_PATTERN, () => { removed = true; return "[USN removed]"; });
  // Records where a value came from. A value that could not be used counts as missing.
  const meta = (name, f, value, extraReview = false) => {
    const used = empty(value) ? { ...f, source: "missing", confidence: 0 } : f;
    fieldMeta[name] = {
      confidence: used.confidence, source: used.source, pages: used.pages, evidence: scrub(used.evidence),
      needsReview: extraReview || empty(value) || used.source !== "explicit" || used.confidence < REVIEW_CONFIDENCE,
    };
    return value;
  };
  const read = (name, make, extraReview) => { const f = readField(w, name); return meta(name, f, make(f.value, f), extraReview); };
  const text = (name, max) => read(name, (v) => scrub(clean(v, max)) || null);

  const title = read("title", (v) => { const s = scrub(clean(v, 140)).slice(0, 140); return s.length >= 3 ? s : null; });
  // The summary keeps its line breaks.
  const summary = read("summary", (v) => (typeof v === "string" ? scrub(v.split("\n").map((l) => clean(l, MAX_SUMMARY)).filter(Boolean).join("\n")).slice(0, MAX_SUMMARY) || null : null));
  const kind = read("kind", (v) => (KINDS.some(([k]) => k === v) ? v : null));
  const refNumber = text("refNumber", 120);
  const issuedBy = text("issuedBy", 160);
  const sections = text("sections", 80);

  const date = (value, endOfDay) => {
    const p = parseDateTime(value, { dateOnlyTime: endOfDay ? "23:59" : "00:00" });
    if (!p) return null;
    const iso = `${p.date}T${p.time}:00+05:30`;
    return inRange(iso, now) ? { ...p, iso } : null;
  };
  const issuedOn = read("issuedOn", (v) => date(v, false)?.date || null);
  const dt = (key, label, endOfDay) => {
    const f = readField(w, key);
    const p = date(f.value, endOfDay);
    if (f.value && !p) warn(key, "date_unreadable", `The ${label} could not be used as a date, so it was left empty.`);
    if (p && !p.hasTime) warn(key, "time_not_stated", `No time is printed for the ${label}; ${endOfDay ? "end of day (11:59 PM)" : "start of day (12:00 AM)"} was used. Please set the real time.`);
    if (p?.ambiguous) warn(key, "time_ambiguous", `The ${label} time ${p.time} could be morning or afternoon. Please check.`);
    meta(key, f, p?.iso || null, Boolean(p && (!p.hasTime || p.ambiguous || p.converted)));
    return p?.iso || null;
  };
  const deadline = dt("deadline", "last date", true);
  const eventAt = dt("eventDate", "date of the event", false);

  const importantDates = read("importantDates", (v) => (Array.isArray(v) ? v : []).map((x) => {
    if (!isObj(x)) return null;
    const label = scrub(clean(typeof x.label === "string" ? x.label : "", DATE_LABEL_MAX));
    const p = date(typeof x.date === "string" ? x.date : "", false);
    return label && p ? { label, date: p.date, time: p.hasTime ? p.time : null } : null;
  }).filter(Boolean).slice(0, MAX_DATES));
  const instructions = read("instructions", (v) => (Array.isArray(v) ? v : []).map((x) => scrub(clean(typeof x === "string" ? x : "", POINT_MAX))).filter(Boolean).slice(0, MAX_POINTS));

  const namedRaw = readField(w, "departments");
  const named = [...new Set((Array.isArray(namedRaw.value) ? namedRaw.value : []).map((d) => matchDepartment(String(d), departments)).filter(Boolean))];
  meta("departments", namedRaw, named);
  const years = read("years", (v) => [...new Set((Array.isArray(v) ? v : []).filter((y) => Number.isInteger(y) && y >= 1 && y <= 5))].sort());
  const urgency = read("urgency", (v) => URGENCY_BY_WORD[v] ?? null, true);

  const linkRaw = readField(w, "link");
  let link = cleanUrl(linkRaw.value);
  if (linkRaw.value && !link) warn("link", "link_unusable", "The link was not a normal web address, so it was left empty.");
  meta("link", linkRaw, link);
  const qrUrls = [...new Set((Array.isArray(qrLinks) ? qrLinks : []).map(cleanUrl).filter(Boolean))].slice(0, 3);
  if (!link && qrUrls.length) {
    link = qrUrls[0];
    fieldMeta.link = { confidence: 1, source: "explicit", pages: [1], evidence: "Read from the QR code on the circular", needsReview: true };
    warn("link", "qr_link_used", `The link was read from the QR code on the circular (${new URL(link).host}). Please open it and check it is the right page.`);
  }

  const isExamTimetable = readField(w, "isExamTimetable").value === true;
  const listsStudents = readField(w, "listsStudents").value === true || removed;
  if (isExamTimetable) warn("kind", "exam_timetable", "This looks like an exam timetable. For countdowns and exam reminders, upload it under Exam notices (it goes to the head of department for approval).");
  if (listsStudents) warn("summary", "lists_students", "The document seems to list individual students. Everyone this circular is for will be able to open the whole file: upload a copy without the list if it should stay private.");

  const docKind = ["digital", "scanned", "mixed"].includes(raw.documentKind) ? raw.documentKind : null;
  const result = {
    title, summary, kind: kind || (isExamTimetable ? "exam" : null), refNumber, issuedOn, issuedBy, departments: named, years, sections, urgency,
    deadline, eventAt, importantDates, instructions, link, isExamTimetable, listsStudents, qrLinks: qrUrls,
    sourceDocument: { filename, pageCount, kind: docKind },
    extractionStatus: "completed", requiresReview: true, extractedAt: now.toISOString(),
  };
  return { ok: true, result, fieldMeta, warnings, requiresReview: true };
}
