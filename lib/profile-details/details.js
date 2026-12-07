// The extra details a student can keep on their profile. No imports, so the tests can load it.
// Everything is optional. Government ID numbers are deliberately not collected.
export const GENDERS = ["Female", "Male", "Non-binary", "Prefer not to say"];
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export const RESIDENCES = ["Day scholar", "Hostel", "PG or rented room"];

export const FIELDS = ["gender", "date_of_birth", "blood_group", "phone", "personal_email", "residence", "address", "city", "state", "pincode", "parent_name", "parent_phone", "admission_year"];

const text = (v, max) => String(v ?? "").trim().slice(0, max) || null;
const pick = (v, list) => (list.includes(v) ? v : null);

// Returns { values } ready to save, or { error } naming the first thing to put right.
export function cleanDetails(input = {}, today = new Date()) {
  const values = {
    gender: pick(input.gender, GENDERS),
    date_of_birth: text(input.date_of_birth, 10),
    blood_group: pick(input.blood_group, BLOOD_GROUPS),
    phone: text(input.phone, 20),
    personal_email: text(input.personal_email, 120)?.toLowerCase() ?? null,
    residence: pick(input.residence, RESIDENCES),
    address: text(input.address, 300),
    city: text(input.city, 60),
    state: text(input.state, 60),
    pincode: text(input.pincode, 10),
    parent_name: text(input.parent_name, 80),
    parent_phone: text(input.parent_phone, 20),
    admission_year: null,
  };
  const dob = values.date_of_birth;
  if (dob) {
    const d = new Date(`${dob}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dob || d > today || d.getUTCFullYear() < 1940) return { error: "Enter a real date of birth." };
  }
  for (const [key, label] of [["phone", "phone number"], ["parent_phone", "parent or guardian's phone number"]]) {
    const v = values[key];
    if (v && !(/^\+?[\d\s-]+$/.test(v) && v.replace(/\D/g, "").length >= 10 && v.replace(/\D/g, "").length <= 13)) return { error: `Enter the ${label} with at least 10 digits.` };
  }
  if (values.personal_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.personal_email)) return { error: "Enter a valid personal email address." };
  if (values.pincode && !/^\d{6}$/.test(values.pincode)) return { error: "The PIN code has 6 digits." };
  const year = String(input.admission_year ?? "").trim();
  if (year) {
    const n = Number(year);
    if (!Number.isInteger(n) || n < 2000 || n > today.getFullYear()) return { error: "Enter the year you joined, for example 2025." };
    values.admission_year = n;
  }
  return { values };
}

export function passwordProblem({ current, next, confirm }) {
  if (!current) return "Enter your current password.";
  if (String(next || "").length < 8) return "Use at least 8 characters for your new password.";
  if (next !== confirm) return "The two new passwords don't match.";
  if (next === current) return "Your new password must be different from your old one.";
  return null;
}
