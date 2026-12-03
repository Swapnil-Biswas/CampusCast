// The two kinds of hand-written post. Pages, actions and the editor all read their differences from here.
import { RESEARCH_SPEC, researchRules } from "../research/rules.js";
import { INTERNSHIP_SPEC, internshipRules } from "../internships/rules.js";

export const KINDS = {
  research: {
    table: "research_posts",
    noun: "research post",
    canPost: "can_post_research",            // SQL function in dashboard-16: an admin, or verified faculty
    denied: "Only faculty and admins can post research.",
    path: "/dashboard/research",
    spec: RESEARCH_SPEC,
    rules: researchRules,
  },
  internships: {
    table: "internships",
    noun: "internship",
    canPost: "can_post_internships",         // SQL function in dashboard-16: an admin, or a club admin (organiser)
    denied: "Only admins and club organisers can post internships.",
    path: "/dashboard/internships",
    spec: INTERNSHIP_SPEC,
    rules: internshipRules,
  },
};
