import { BRANCHES } from "../college.js";

// Turns the AI's answer into safe values for the "Publish a notice" form. Anything unusable becomes empty,
// so the person filling the form sees a blank field rather than a wrong one.
const CATEGORY_IDS = ["general", "department", "exam", "workshop", "hackathon", "cultural"];
const val = (x) => (x && typeof x === "object" && !Array.isArray(x) && "value" in x ? x.value : x);
const clean = (s, max) => {
  if (typeof s !== "string") return "";
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
};

function realDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return null;
  const [y, m, d] = s.split("-").map(Number);
  const back = new Date(Date.UTC(y, m - 1, d));
  return back.getUTCFullYear() === y && back.getUTCMonth() === m - 1 && back.getUTCDate() === d ? s : null;
}
const realTime = (s) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(s || "") ? s : null);

export function normalizeNotice(input = {}) {
  const title = clean(val(input.title), 140);
  const body = clean(val(input.body), 4000);
  const category = CATEGORY_IDS.includes(val(input.category)) ? val(input.category) : "general";
  const depts = Array.isArray(val(input.departments)) ? [...new Set(val(input.departments).filter((d) => BRANCHES.includes(d)))] : [];
  const years = Array.isArray(val(input.years)) ? [...new Set(val(input.years).map(Number).filter((y) => [1, 2, 3, 4].includes(y)))].sort() : [];
  const date = realDate(val(input.eventDate));
  const time = realTime(val(input.eventTime));
  // The form's date-and-time box takes local time "YYYY-MM-DDTHH:MM". Without a printed time, 09:00 is used.
  const eventAt = date ? `${date}T${time || "09:00"}` : "";
  return { title: title.length >= 3 ? title : "", body, category, depts, years, eventAt, eventTimeGuessed: !!date && !time };
}
