import test from "node:test";
import assert from "node:assert/strict";
import { branchYear } from "../../lib/dash/meta.js";
import { guessFromEmail } from "../../lib/college.js";

const DEC_2026 = new Date("2026-12-08T10:00:00+05:30");

test("the people list writes the year out in full", () => {
  assert.equal(branchYear("AI & Machine Learning", 2), "AI&ML · Year 2");
  assert.equal(branchYear("Computer Science & Engineering", "3"), "CSE · Year 3");
});

test("what the student filled in wins over the email", () => {
  assert.equal(branchYear("AI & Machine Learning", 2, { branch: "Computer Science & Engineering", year: 3 }), "AI&ML · Year 2");
});

test("a profile not filled in yet is guessed from the email, and says so", () => {
  assert.equal(branchYear(null, null, guessFromEmail("25ug1bycs9906@bmsit.in", DEC_2026)), "CSE · Year 2 (guessed from email)");
  assert.equal(branchYear(null, null, guessFromEmail("24yg1bycs999@bmsit.in", DEC_2026)), "CSE · Year 3 (guessed from email)");
  assert.equal(branchYear("Civil Engineering", null, guessFromEmail("1by23cv238@bmsit.in", DEC_2026)), "Civil · Year 4 (guessed from email)");
});

test("with nothing filled in and no student email, it says so instead of a stray dot and Y", () => {
  assert.equal(branchYear(null, null, guessFromEmail("teacher@bmsit.in")), "Not filled in yet");
  assert.equal(branchYear("", 0), "Not filled in yet");
  assert.equal(branchYear("Civil Engineering", null), "Civil");
});

test("the email guess: both formats, long roll numbers, and no year for postgraduates", () => {
  assert.deepEqual(guessFromEmail("25ug1byai999@bmsit.in", DEC_2026), { branch: "AI & Machine Learning", year: 2 });
  assert.deepEqual(guessFromEmail("25ug1bycs0999@bmsit.in", DEC_2026), { branch: "Computer Science & Engineering", year: 2 });
  assert.deepEqual(guessFromEmail("1BY23IS101@BMSIT.IN", DEC_2026), { branch: "Information Science & Engineering", year: 4 });
  assert.deepEqual(guessFromEmail("25pg1byme012@bmsit.in", DEC_2026), { branch: "Mechanical Engineering", year: null });
  assert.equal(guessFromEmail("someone@gmail.com"), null);
  assert.equal(guessFromEmail("25ug1bycs001@other.ac.in"), null);
});
