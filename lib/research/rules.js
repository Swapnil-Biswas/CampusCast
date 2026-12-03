// Research opportunities: the form, the checks that go beyond a single field, and the student's filters.
import { isOpen } from "../opportunities/core.js";

export const RESEARCH_SPEC = [
  { k: "title", t: "text", label: "Project title", req: true, min: 3, max: 160 },
  { k: "field", t: "text", label: "Research field", req: true, max: 80, ph: "e.g. Machine learning, Public health" },
  { k: "description", t: "textarea", label: "What the research is about", req: true, max: 4000, help: "Use your own words: the problem, the approach and what a student would do." },
  { k: "mentor_name", t: "text", label: "Mentor or lead", req: true, max: 120, ph: "Name and designation, as you want students to see it" },
  { k: "how_to_apply", t: "textarea", label: "How to apply", req: true, max: 2000, help: "For example: send your CV and two lines on why you are interested to the email in the link." },
  { k: "deadline", t: "date", label: "Apply by", req: true },
  { k: "link", t: "url", label: "Link (optional)", max: 500, help: "A page with more details. It must start with https://" },
];

export function researchRules(patch, { checkDate, now }) {
  if (checkDate && patch.deadline && !isOpen(patch.deadline, now)) {
    return ["The apply-by date has already passed. Choose a later date before publishing."];
  }
  return [];
}

// Published posts only. `state`: "open" (deadline not passed), "closed" or "all".
export function filterResearch(posts, { q = "", field = "", state = "open" } = {}, now = new Date()) {
  const needle = q.trim().toLowerCase();
  return posts.filter((p) => {
    const open = isOpen(p.deadline, now);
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
