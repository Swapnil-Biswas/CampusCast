// Internships: the form, the checks that go beyond a single field, the labels and the student's filters.
import { isOpen } from "../opportunities/core.js";

export const WORK_MODES = [["onsite", "On site"], ["remote", "Remote"], ["hybrid", "Hybrid"]];
const MODE_LABEL = Object.fromEntries(WORK_MODES);

export const INTERNSHIP_SPEC = [
  { k: "title", t: "text", label: "Role", req: true, min: 3, max: 160, ph: "e.g. Backend developer intern" },
  { k: "organiser", t: "text", label: "Company or organiser", req: true, min: 2, max: 160 },
  { k: "description", t: "textarea", label: "What the intern will do", req: true, max: 4000 },
  { k: "work_mode", t: "select", label: "Work mode", req: true, options: WORK_MODES },
  { k: "location", t: "text", label: "Location (city or venue)", max: 160, help: "Needed unless the role is fully remote." },
  { k: "stipend_amount", t: "number", label: "Stipend per month (rupees)", min: 0, max: 10000000, help: "0 if unpaid. Leave empty if it is not stated." },
  { k: "stipend_note", t: "text", label: "Stipend note (optional)", max: 200, ph: "e.g. Performance bonus after 3 months" },
  { k: "duration", t: "text", label: "Duration", req: true, max: 80, ph: "e.g. 6 weeks, or Jan to Jun 2027" },
  { k: "eligibility", t: "textarea", label: "Who can apply (optional)", max: 1000, help: "For example: third-year CSE students with Python." },
  { k: "deadline", t: "date", label: "Apply by", req: true },
  { k: "how_to_apply", t: "textarea", label: "How to apply", req: true, max: 2000 },
  { k: "link", t: "url", label: "Link (optional)", max: 500, help: "The application page or the company's careers page. It must start with https://" },
];

export function internshipRules(patch, { publish, checkDate, now }) {
  const errors = [];
  if (publish && patch.work_mode && patch.work_mode !== "remote" && !patch.location) {
    errors.push("Location is needed before publishing, unless the role is fully remote.");
  }
  if (checkDate && patch.deadline && !isOpen(patch.deadline, now)) {
    errors.push("The apply-by date has already passed. Choose a later date before publishing.");
  }
  return errors;
}

const isStated = (p) => p.stipend_amount !== null && p.stipend_amount !== undefined;

// What students see about the pay. A stipend that was not stated is said so, never guessed.
export function stipendLabel(p) {
  if (p.stipend_amount === null || p.stipend_amount === undefined) return "Stipend not stated";
  const n = Number(p.stipend_amount);
  if (n === 0) return "Unpaid";
  return `₹${n.toLocaleString("en-IN")} a month${p.stipend_note ? ` · ${p.stipend_note}` : ""}`;
}

export const modeLabel = (mode) => MODE_LABEL[mode] || "Not stated";

// Published posts only. `pay`: "paid", "unpaid", "unstated" or "" (any). `mode`: onsite, remote, hybrid or "" (any).
export function filterInternships(posts, { q = "", mode = "", pay = "", state = "open" } = {}, now = new Date()) {
  const needle = q.trim().toLowerCase();
  return posts.filter((p) => {
    const open = isOpen(p.deadline, now);
    if (state === "open" && !open) return false;
    if (state === "closed" && open) return false;
    if (mode && p.work_mode !== mode) return false;
    if (pay === "paid" && !(isStated(p) && Number(p.stipend_amount) > 0)) return false;
    if (pay === "unpaid" && (isStated(p) === false || Number(p.stipend_amount) !== 0)) return false;
    if (pay === "unstated" && isStated(p)) return false;
    if (needle && ![p.title, p.organiser, p.location, p.description].some((v) => v && v.toLowerCase().includes(needle))) return false;
    return true;
  });
}
