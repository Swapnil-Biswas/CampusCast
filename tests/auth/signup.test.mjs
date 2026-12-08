import test from "node:test";
import assert from "node:assert/strict";
import { checkIdPhoto, isCode, normalizePhone, readSignup } from "../../lib/auth/signup.js";

test("mobile numbers are stored as +91 and ten digits", () => {
  assert.equal(normalizePhone("98765 43210"), "+919876543210");
  assert.equal(normalizePhone("+91 98765-43210"), "+919876543210");
  assert.equal(normalizePhone("919876543210"), "+919876543210");
  assert.equal(normalizePhone("09876543210"), "+919876543210");
  assert.equal(normalizePhone("12345 67890"), null, "Indian mobiles start with 6 to 9");
  assert.equal(normalizePhone("98765"), null);
  assert.equal(normalizePhone(""), null);
});

const form = (o) => (k) => o[k];
const good = { email: "25ug1bycs001@bmsit.in", full_name: "  Aditi   Sharma ", section: "c", phone: "98765 43210", password: "longenough" };

test("a student email fills in department, year, batch and USN", () => {
  const r = readSignup(form(good));
  assert.deepEqual(r.errors, []);
  assert.equal(r.values.fullName, "Aditi Sharma");
  assert.equal(r.values.branch, "Computer Science & Engineering");
  assert.equal(r.values.usn, "1BY25CS001");
  assert.equal(r.values.batch, 2025);
  assert.equal(r.values.section, "C");
  assert.equal(r.values.phone, "+919876543210");
  assert.ok(r.values.year >= 1 && r.values.year <= 4);
});

test("other college emails choose department and year themselves", () => {
  const base = { ...good, email: "aditi.cs@bmsit.in" };
  assert.deepEqual(readSignup(form(base)).errors, ["Choose your department.", "Choose your year."]);
  const ok = readSignup(form({ ...base, branch: "AI & Machine Learning", year: "2" }));
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.values.usn, null);
});

test("each missing field is named", () => {
  const r = readSignup(form({ email: "x", full_name: "A", section: "Z", phone: "123", password: "short" }));
  assert.deepEqual(r.errors, ["Enter your college email.", "Enter your full name as it is on your ID card.", "Choose your department.", "Choose your year.",
    "Choose your section.", "Enter a 10-digit mobile number.", "Use at least 8 characters for your password."]);
});

test("the ID card photo and the code", () => {
  assert.match(checkIdPhoto(null), /Add a photo/);
  assert.match(checkIdPhoto({ size: 10, type: "application/pdf" }), /JPG, PNG or WebP/);
  assert.match(checkIdPhoto({ size: 5 * 1024 * 1024, type: "image/jpeg" }), /larger than 4 MB/);
  assert.equal(checkIdPhoto({ size: 1000, type: "image/jpeg" }), null);
  assert.equal(isCode("123 456"), true);
  assert.equal(isCode("12345"), false);
  assert.equal(isCode("abcdef"), false);
});

test("faculty give name, college email, department, mobile and a password", async () => {
  const { readFacultySignup, signupKind } = await import("../../lib/auth/signup.js");
  const ok = readFacultySignup(form({ email: "Anita.Rao@bmsit.in", full_name: "Dr.  Anita Rao", branch: "Mechanical Engineering", phone: "9876543210", password: "longenough" }));
  assert.deepEqual(ok.errors, []);
  assert.deepEqual([ok.values.email, ok.values.fullName, ok.values.phone], ["anita.rao@bmsit.in", "Dr. Anita Rao", "+919876543210"]);
  const student = readFacultySignup(form({ email: "25ug1bycs001@bmsit.in", full_name: "X Y", branch: "Mechanical Engineering", phone: "9876543210", password: "longenough" }));
  assert.match(student.errors[0], /student email/, "a student cannot skip the ID card by choosing Faculty");
  assert.deepEqual(readFacultySignup(form({})).errors.length, 5);
  assert.equal(signupKind("faculty"), "faculty");
  assert.equal(signupKind("anything else"), "student");
});
