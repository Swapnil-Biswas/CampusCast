// Research opportunities: the form, the checks that go beyond a single field, and the student's filters.
import { isOpen } from "../opportunities/core.js";

export const RESEARCH_SPEC = [
  { k: "title", t: "text", label: "Project or programme title", req: true, min: 3, max: 160 },
  { k: "organiser", t: "text", label: "Organiser (company, lab or institute)", max: 160, ph: "e.g. Google, IIT Madras, BMSIT" },
  { k: "field", t: "text", label: "Research field", max: 80, ph: "e.g. Machine learning, Public health" },
  { k: "description", t: "textarea", label: "What the research is about", max: 4000, help: "Only what the poster or page says. Leave empty if it says nothing." },
  { k: "mentor_name", t: "text", label: "Mentor or lead", max: 120, ph: "Name and designation, if one is named" },
  { k: "eligibility", t: "textarea", label: "Who can apply (optional)", max: 1000 },
  { k: "funding_note", t: "text", label: "Funding (optional)", max: 200, ph: "e.g. ₹70,000 to ₹80,000 a month" },
  { k: "how_to_apply", t: "textarea", label: "How to apply", max: 2000 },
  { k: "deadline", t: "date", label: "Apply by (optional)", help: "Leave empty when there is no fixed deadline." },
  { k: "link", t: "url", label: "Link", max: 500, help: "The official page or application link. It must start with https://" },
];

// Publishing needs a title, someone to ask (an organiser or a mentor) and a way to apply (a link or instructions).
export function researchRules(patch, { publish, checkDate, now }) {
  const errors = [];
  if (publish && !patch.organiser && !patch.mentor_name) errors.push("Organiser or mentor is needed before publishing.");
  if (publish && !patch.link && !patch.how_to_apply) errors.push("Add a link or how to apply before publishing.");
  if (checkDate && patch.deadline && !isOpen(patch.deadline, now)) {
    errors.push("The apply-by date has already passed. Choose a later date before publishing.");
  }
  return errors;
}

// Published posts only. `state`: "open" (deadline not passed), "closed" or "all".
export function filterResearch(posts, { q = "", field = "", state = "open" } = {}, now = new Date()) {
  const needle = q.trim().toLowerCase();
  return posts.filter((p) => {
    const open = !p.deadline || isOpen(p.deadline, now);   // no fixed deadline counts as open
    if (state === "open" && !open) return false;
    if (state === "closed" && open) return false;
    if (field && p.field !== field) return false;
    if (needle && ![p.title, p.field, p.description, p.mentor_name].some((v) => v && v.toLowerCase().includes(needle))) return false;
    return true;
  });
}

// The research fields students can pick from: the ones in use, A to Z.
export function researchFields(posts) {
  return [...new Set(posts.map((p) => p.field).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
