// Checks for the one-step sign-up form. No imports from the server, so the tests and the browser can use it too.
import { BRANCHES, YEARS, parseStudentEmail } from "../college.js";
import { SECTIONS } from "../routine/routine.js";

export const ID_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const ID_MAX_BYTES = 4 * 1024 * 1024;

// An Indian mobile number as +91XXXXXXXXXX, or null. Accepts spaces, dashes, a leading 0, +91 or 91.
export function normalizePhone(input) {
  let d = String(input || "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

// Reads the sign-up fields. Branch, year, batch and USN come from a student email when it has them.
// Returns { values, errors } where errors is a list of plain sentences (empty when everything is fine).
export function readSignup(get) {
  const email = String(get("email") || "").trim().toLowerCase();
  const fullName = String(get("full_name") || "").trim().replace(/\s+/g, " ");
  const password = String(get("password") || "");
  const section = String(get("section") || "").trim().toUpperCase();
  const phoneRaw = String(get("phone") || "").trim();
  const fromEmail = parseStudentEmail(email);
  const branch = fromEmail?.branch || String(get("branch") || "");
  const year = fromEmail?.year ? Math.min(4, fromEmail.year) : Number(get("year")) || null;
  const phone = normalizePhone(phoneRaw);

  const errors = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Enter your college email.");
  if (fullName.length < 2) errors.push("Enter your full name as it is on your ID card.");
  if (!BRANCHES.includes(branch)) errors.push("Choose your department.");
  if (!YEARS.includes(year)) errors.push("Choose your year.");
  if (!SECTIONS.includes(section)) errors.push("Choose your section.");
  if (!phone) errors.push("Enter a 10-digit mobile number.");
  if (password.length < 8) errors.push("Use at least 8 characters for your password.");

  return {
    values: { email, fullName, branch, year, section, phone, phoneRaw, batch: fromEmail?.batch ?? null, usn: fromEmail?.usn ?? null },
    password,
    errors,
  };
}

// Faculty: name, college email, department, mobile number and a password. No year, section or ID card.
// A student-style email (25ug1bycs001@bmsit.in) is refused here, so students don't skip the ID card by choosing Faculty.
export function readFacultySignup(get) {
  const email = String(get("email") || "").trim().toLowerCase();
  const fullName = String(get("full_name") || "").trim().replace(/\s+/g, " ");
  const password = String(get("password") || "");
  const branch = String(get("branch") || "");
  const phoneRaw = String(get("phone") || "").trim();
  const phone = normalizePhone(phoneRaw);

  const errors = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Enter your college email.");
  else if (parseStudentEmail(email)) errors.push("This is a student email. Choose “Student” above to sign up as a student.");
  if (fullName.length < 2) errors.push("Enter your full name.");
  if (!BRANCHES.includes(branch)) errors.push("Choose your department.");
  if (!phone) errors.push("Enter a 10-digit mobile number.");
  if (password.length < 8) errors.push("Use at least 8 characters for your password.");
  return { values: { email, fullName, branch, phone, phoneRaw }, password, errors };
}

export const signupKind = (v) => (v === "faculty" ? "faculty" : "student");

export function checkIdPhoto(file) {
  if (!file || typeof file === "string" || !file.size) return "Add a photo of the front of your ID card.";
  if (!ID_TYPES[file.type]) return "The ID card photo must be a JPG, PNG or WebP image.";
  if (file.size > ID_MAX_BYTES) return "The ID card photo is larger than 4 MB. Try a smaller photo.";
  return null;
}

export const cleanCode = (v) => String(v || "").replace(/\s+/g, "");
export const isCode = (v) => /^\d{6,10}$/.test(cleanCode(v));
