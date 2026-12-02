import { cleanUrl } from "../hackathons/normalize.js";
import { toIso } from "../hackathons/validate.js";
import { DATE_LABEL_MAX, KINDS, MAX_DATES, MAX_DETAILS_BYTES, MAX_POINTS, MAX_SUMMARY, POINT_MAX, USN_PATTERN, bytesOf } from "./kinds.js";

// Server-side checks for what a teacher saves from the circular editor. The browser's form is never trusted, and the
// database enforces the posting rules again. A bad typed value is refused with a message, not silently dropped.

const text = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");
const orNull = (s) => (s ? s : null);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

/**
 * @param allowed  names of the departments this person may post for (every department for a super-admin)
 * @returns { ok: true, patch, details } | { ok: false, errors: string[] }
 */
export function validateCircular(input, { allowed = [], isSuper = false, isAdmin = false, wasUrgency = null } = {}) {
  const errors = [];
  const i = input && typeof input === "object" ? input : {};
  const err = (m) => errors.push(m);

  const title = text(i.title, 140);
  if (title.length < 3) err("Give the circular a title (at least 3 characters).");

  const all = Boolean(i.allDepts);
  const depts = all ? [] : [...new Set((Array.isArray(i.depts) ? i.depts : []).filter((d) => typeof d === "string"))];
  if (all && !isSuper) err("Only the central admin can post to every department.");
  if (!all && !depts.length) err("Choose at least one department.");
  if (depts.some((d) => !allowed.includes(d))) err("You can only post for your own departments.");
  const years = [...new Set((Array.isArray(i.years) ? i.years : []).map(Number).filter((y) => Number.isInteger(y) && y >= 1 && y <= 5))].sort();

  const urgency = Number(i.urgency);
  if (![0, 1, 2, 3].includes(urgency)) err("Choose how urgent it is.");
  else if (urgency === 0 && !isAdmin && wasUrgency !== 0) err("Only admins can mark a circular Now.");

  const when = {};
  for (const [key, label] of [["deadline", "last date"], ["eventAt", "event date"]]) {
    const raw = i[key];
    if (raw === "" || raw === null || raw === undefined) { when[key] = null; continue; }
    when[key] = toIso(raw);
    if (!when[key]) err(`The ${label} is not a real date and time.`);
  }
  const issuedOn = text(i.issuedOn, 10);
  if (issuedOn && !isDate(issuedOn)) err("The date on the circular is not a real date.");

  const rows = Array.isArray(i.importantDates) ? i.importantDates : [];
  const importantDates = [];
  rows.forEach((row, n) => {
    const x = row && typeof row === "object" ? row : {};
    const label = text(x.label, DATE_LABEL_MAX), date = text(x.date, 10), time = text(x.time, 5);
    if (!label && !date) return;       // an empty row is simply left out
    if (!label) err(`Important date ${n + 1} needs to say what it is for.`);
    if (!isDate(date)) err(`Important date ${n + 1} needs a real date.`);
    importantDates.push({ label, date, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null });
  });
  if (importantDates.length > MAX_DATES) err(`There can be at most ${MAX_DATES} important dates.`);
  const instructions = (Array.isArray(i.instructions) ? i.instructions : typeof i.instructions === "string" ? i.instructions.split("\n") : [])
    .map((x) => text(x, POINT_MAX)).filter(Boolean).slice(0, MAX_POINTS);

  const linkText = text(i.link, 500);
  const link = linkText ? cleanUrl(linkText) : null;
  if (linkText && !link) err("The link must be a web address (https://...).");

  const details = { important_dates: importantDates, instructions };
  if (!errors.length && bytesOf(details) > MAX_DETAILS_BYTES) err("The dates and instructions are too long. Please shorten them.");

  if (errors.length) return { ok: false, errors: errors.slice(0, 12) };
  return {
    ok: true,
    patch: {
      title, summary: orNull(text(i.summary, MAX_SUMMARY)), kind: KINDS.some(([k]) => k === i.kind) ? i.kind : "general",
      ref_number: orNull(text(i.refNumber, 120)), issued_on: orNull(issuedOn), issued_by: orNull(text(i.issuedBy, 160)),
      audience_depts: all ? null : depts, audience_years: years.length ? years : null, sections: orNull(text(i.sections, 80)),
      urgency, deadline_at: when.deadline, event_at: when.eventAt, link,
    },
    details,
  };
}

/** Before publishing. `blocking` must be fixed; `hints` are worth a second look. */
export function publishIssues(c, nowMs = Date.now()) {
  const blocking = [], hints = [];
  if (!c.title || c.title.length < 3 || c.title === "Untitled circular") blocking.push("Give the circular a title.");
  if (!String(c.summary || "").trim()) blocking.push("Write what students need to know.");
  if (c.deadline_at && new Date(c.deadline_at).getTime() <= nowMs) hints.push("The last date has already passed.");
  if (!c.issued_by) hints.push("Nobody is named as issuing it.");
  const everything = [c.title, c.summary, ...(c.details?.instructions || [])].join(" ");
  if (new RegExp(USN_PATTERN.source, "i").test(everything)) hints.push("The text contains a student USN. Everyone this circular is for can read it.");
  return { blocking, hints };
}
