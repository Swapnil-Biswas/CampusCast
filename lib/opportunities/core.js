// Shared rules for posts that people write by hand: research and internships. Nothing here reads a poster or calls an AI;
// every value is typed or chosen by the author. The database (dashboard-16-research-internships.sql) enforces the same rules.

export const TIME_ZONE = "Asia/Kolkata";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Trimmed text, or null when empty. Control characters are removed.
export function cleanText(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  return s || null;
}

// Only https links. Optional: an empty value is fine.
export function isHttpsUrl(value) {
  if (!value) return true;
  if (value.length > 500 || !/^https:\/\/\S+$/i.test(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.includes(".");
  } catch {
    return false;
  }
}

// A real calendar date written as YYYY-MM-DD (rejects 31 February and the like).
export function isRealDate(value) {
  if (!DATE_RE.test(value || "")) return false;
  const [y, m, d] = value.split("-").map(Number);
  const back = new Date(Date.UTC(y, m - 1, d));
  return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d;
}

// Today's date in India as YYYY-MM-DD. Deadlines are whole days, so the time of day does not matter.
export function istToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// A deadline counts as open through the whole of that day (India time).
export function isOpen(deadline, now = new Date()) {
  return !!deadline && String(deadline).slice(0, 10) >= istToday(now);
}

// Whole days from today to the deadline (0 = last day, negative = passed).
export function daysLeft(deadline, now = new Date()) {
  const ms = Date.parse(`${String(deadline).slice(0, 10)}T00:00:00Z`) - Date.parse(`${istToday(now)}T00:00:00Z`);
  return Math.round(ms / 864e5);
}

const blank = (v) => v === undefined || v === null || (typeof v === "string" && !cleanText(v));

/**
 * Checks and cleans the values for one form. `spec` lists the fields:
 *   { k, t: "text" | "textarea" | "url" | "date" | "select" | "number", label, req, max, min, options }
 * With publish: true every required field must be filled in.
 * Returns { ok, errors, patch } where patch holds the cleaned values (null for empty ones).
 */
export function validateFields(spec, data = {}, { publish = false } = {}) {
  const errors = [];
  const patch = {};
  for (const f of spec) {
    const raw = data[f.k];
    if (blank(raw)) {
      patch[f.k] = null;
      if (publish && f.req) errors.push(`${f.label} is needed before publishing.`);
      continue;
    }
    if (f.t === "number") {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < (f.min ?? 0) || n > (f.max ?? Infinity)) {
        errors.push(`${f.label}: enter a number${f.max != null ? ` from ${f.min ?? 0} to ${f.max}` : ""}.`);
        continue;
      }
      patch[f.k] = Math.round(n * 100) / 100;
    } else if (f.t === "select") {
      if (!f.options.some(([v]) => v === raw)) { errors.push(`${f.label}: choose one of the options.`); continue; }
      patch[f.k] = raw;
    } else if (f.t === "date") {
      if (!isRealDate(String(raw))) { errors.push(`${f.label}: use a real date.`); continue; }
      patch[f.k] = String(raw);
    } else if (f.t === "url") {
      const s = cleanText(raw);
      if (!isHttpsUrl(s)) { errors.push(`${f.label} must start with https:// and be a full web address.`); continue; }
      patch[f.k] = s;
    } else {
      const s = cleanText(raw);
      if (f.min && s.length < f.min) { errors.push(`${f.label} needs at least ${f.min} characters.`); continue; }
      if (f.max && s.length > f.max) { errors.push(`${f.label} is too long (at most ${f.max} characters).`); continue; }
      patch[f.k] = s;
    }
  }
  return { ok: errors.length === 0, errors, patch };
}

/**
 * Full check for one post. `kind` is an entry from kinds.js. `checkDate` defaults to `publish`: a published post can be
 * edited after its deadline has passed, but it cannot be published with a deadline that is already over.
 */
export function validatePost(kind, data, { publish = false, checkDate = publish, now = new Date() } = {}) {
  const base = validateFields(kind.spec, data, { publish });
  const extra = kind.rules(base.patch, { publish, checkDate, now });
  const errors = [...base.errors, ...extra];
  return { ok: errors.length === 0, errors, patch: base.patch };
}

// "Thu, 10 Dec 2026" for a YYYY-MM-DD date. Noon India time keeps the day the same on any server clock.
export function fmtDay(ymd) {
  if (!isRealDate(String(ymd || "").slice(0, 10))) return "";
  return new Intl.DateTimeFormat("en-IN", { timeZone: TIME_ZONE, weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .format(new Date(`${String(ymd).slice(0, 10)}T12:00:00+05:30`));
}
