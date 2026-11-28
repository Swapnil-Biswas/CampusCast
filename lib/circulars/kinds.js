// The kinds of department circular, and the limits shared by the AI answer checker, the editor and the pages.
export const KINDS = [
  ["general", "General"], ["academic", "Academic"], ["exam", "Exam related"], ["fees", "Fees and forms"],
  ["event", "Event or programme"], ["placement", "Placement and internship"], ["holiday", "Holiday and timings"],
];
export const kindLabel = (v) => KINDS.find(([k]) => k === v)?.[1] || "General";

export const MAX_SUMMARY = 3500;               // the database limit
export const MAX_DATES = 20;
export const MAX_POINTS = 20;
export const DATE_LABEL_MAX = 120;
export const POINT_MAX = 300;
// The database refuses a details column over 60,000 bytes; stay well under it.
export const MAX_DETAILS_BYTES = 45_000;
export const bytesOf = (v) => new TextEncoder().encode(JSON.stringify(v)).length;

// A university seat number such as 1BY25AI282. Circulars with attendance or fee lists carry these.
export const USN_PATTERN = /\b\d[A-Z]{2}\d{2}[A-Z]{2}\d{3}\b/gi;
