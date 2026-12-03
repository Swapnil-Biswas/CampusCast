import { cleanText, isHttpsUrl, isRealDate } from "./core.js";

// Turns the AI's answer into plain values we can save. Everything the AI could not find is null. Nothing is added:
// a value the document did not state stays empty, and a link must be https.

const WORK = ["onsite", "remote", "hybrid"];
const MAX_ITEMS = 15;

// Each field comes back as { value, source, confidence }. A value marked missing, or one the model is unsure of, is dropped.
export function pick(x) {
  if (x === null || x === undefined) return null;
  if (typeof x !== "object" || !("value" in x)) return x;
  if (x.source === "missing" || (typeof x.confidence === "number" && x.confidence < 0.5)) return null;
  return x.value;
}

const txt = (v, max) => {
  const s = cleanText(pick(v));
  return s ? s.slice(0, max) : null;
};

// "jobs.nvidia.com/x" becomes "https://jobs.nvidia.com/x". Anything that is not https after that is dropped.
export function normalizeLink(v) {
  const s = cleanText(pick(v));
  if (!s) return null;
  const withScheme = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(s) ? `https://${s}` : s;
  return isHttpsUrl(withScheme) ? withScheme : null;
}

function normalizeDate(v) {
  const s = pick(v);
  return typeof s === "string" && isRealDate(s.trim()) ? s.trim() : null;
}

function normalizeNumber(v) {
  const n = Number(pick(v));
  return pick(v) === null || pick(v) === "" || !Number.isFinite(n) || n < 0 || n > 10000000 ? null : Math.round(n * 100) / 100;
}

/**
 * @param input  the tool input: { items: [...] }
 * @returns { items: [{ kind, values }], skipped: [{ title, reason }] }
 *   values holds the plain fields for the matching table (research or internships).
 */
export function normalizeOpportunities(input) {
  const raw = Array.isArray(input?.items) ? input.items : [];
  const items = [], skipped = [];
  for (const r of raw.slice(0, MAX_ITEMS)) {
    const kindValue = pick(r.kind);
    const title = txt(r.title, 160);
    const label = title || "(untitled)";
    if (!title || title.length < 3) { skipped.push({ title: label, reason: "No clear title in the document." }); continue; }
    if (kindValue !== "research" && kindValue !== "internship") { skipped.push({ title: label, reason: "It is not clear whether this is research or an internship." }); continue; }
    const workMode = WORK.includes(pick(r.workMode)) ? pick(r.workMode) : null;
    const values = {
      title,
      organiser: txt(r.organiser, 160),
      description: txt(r.description, 4000),
      how_to_apply: txt(r.howToApply, 2000),
      deadline: normalizeDate(r.deadline),
      link: normalizeLink(r.link),
      eligibility: txt(r.eligibility, 1000),
      duration: txt(r.duration, 80),
    };
    if (kindValue === "research") {
      Object.assign(values, { field: txt(r.field, 80), mentor_name: txt(r.mentorName, 120), funding_note: txt(r.fundingNote, 200) });
    } else {
      Object.assign(values, {
        work_mode: workMode, location: txt(r.location, 160), stipend_amount: normalizeNumber(r.stipendAmount), stipend_note: txt(r.stipendNote, 200),
      });
    }
    items.push({ kind: kindValue, values });
  }
  if ((input?.items || []).length > MAX_ITEMS) skipped.push({ title: "(more items)", reason: `Only the first ${MAX_ITEMS} were read.` });
  return { items, skipped };
}
