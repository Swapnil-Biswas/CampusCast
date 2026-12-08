import { cache } from "react";

// College email rule. The authoritative check is public.is_college_email() in
// supabase/setup.sql (it also knows extra domains added in the database).
// This copy is the fallback used when that function isn't installed yet.
export const COLLEGE_DOMAINS = ["bmsit.in"];

export function looksLikeCollegeEmail(email) {
  const domain = String(email || "").toLowerCase().split("@")[1] || "";
  return (
    COLLEGE_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`)) ||
    /\.edu$/.test(domain) || /\.edu\.[a-z]{2}$/.test(domain) || /\.ac\.[a-z]{2}$/.test(domain)
  );
}

export const isCollegeEmail = cache(async function isCollegeEmail(supabase, email) {
  const { data, error } = await supabase.rpc("is_college_email", { email });
  if (error) return looksLikeCollegeEmail(email);
  return data === true;
});

export const COLLEGE_EMAIL_ERROR =
  "Please use your college email (for example college@bmsit.in). Personal emails like Gmail can't be used.";

// VTU branch codes, as they appear in BMSIT student emails and USNs.
export const BRANCH_CODES = {
  ai: "AI & Machine Learning",
  cs: "Computer Science & Engineering",
  cv: "Civil Engineering",
  is: "Information Science & Engineering",
  ad: "AI & Data Science",
  cb: "Computer Science & Business Systems",
  ec: "Electronics & Communication Engineering",
  ee: "Electrical & Electronics Engineering",
  te: "Electronics & Telecommunication Engineering",
  me: "Mechanical Engineering",
};

export const BRANCHES = [...Object.values(BRANCH_CODES), "Other"];
export const YEARS = [1, 2, 3, 4];

// Year of study for a batch: the academic year starts in August, so a 2025 batch
// is in year 1 from Aug 2025 to Jul 2026 and in year 2 from Aug 2026.
export function yearOfStudy(batch, now = new Date()) {
  const academicStart = now.getFullYear() - (now.getMonth() < 7 ? 1 : 0);
  return Math.min(5, Math.max(1, academicStart - batch + 1));
}

// Reads a BMSIT student email. Two formats are in use:
//   Current:  25ug1bycs001@bmsit.in  (25 = batch, ug = undergraduate, 1by = college code, cs = branch, 001 = roll)
//   Older:    1by23cs238@bmsit.in    (1by = college code, 23 = batch, cs = branch, 238 = roll)
// Both give the USN, e.g. 1BY25AI282 or 1BY23CS238. Anything else (staff, other colleges) returns null,
// and the form is filled in by hand.
export function parseStudentEmail(email) {
  const address = String(email || "").trim().toLowerCase();
  let m = /^(\d{2})(ug|pg)(\d[a-z]{2})([a-z]{2})(\d{3})@bmsit\.in$/.exec(address);
  if (m) {
    const [, yy, level, college, code, roll] = m;
    return student(yy, level, college, code, roll);
  }
  m = /^(1by)(\d{2})([a-z]{2})(\d{3})@bmsit\.in$/.exec(address);
  if (m) {
    const [, college, yy, code, roll] = m;
    return student(yy, "ug", college, code, roll);
  }
  return null;
}

function student(yy, level, college, code, roll) {
  const batch = 2000 + Number(yy);
  return {
    batch,
    level,
    branchCode: code,
    branch: BRANCH_CODES[code] ?? null,
    year: yearOfStudy(batch),
    usn: `${college}${yy}${code}${roll}`.toUpperCase(),
  };
}

// A looser guess at branch and year from a BMSIT student email, only for showing admins a profile that is not filled in
// yet. Unlike parseStudentEmail it accepts 2 to 5 digit roll numbers (25ug1bycs9906) and any two letters in place of
// "ug" (24yg1bycs999). Postgraduate emails give no year. Returns { branch, year } (either may be null) or null.
export function guessFromEmail(email, now = new Date()) {
  const address = String(email || "").trim().toLowerCase();
  let yy, code, pg = false;
  let m = /^(\d{2})([a-z]{2})\d[a-z]{2}([a-z]{2})\d{2,5}@bmsit\.in$/.exec(address);
  if (m) { yy = m[1]; pg = m[2] === "pg"; code = m[3]; }
  else if ((m = /^1by(\d{2})([a-z]{2})\d{2,5}@bmsit\.in$/.exec(address))) { yy = m[1]; code = m[2]; }
  else return null;
  const branch = BRANCH_CODES[code] ?? null;
  const year = pg ? null : yearOfStudy(2000 + Number(yy), now);
  return branch || year ? { branch, year } : null;
}
