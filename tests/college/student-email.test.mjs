// Student email formats: the current 25ug1bycs001@bmsit.in and the older 1by23cs238@bmsit.in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStudentEmail } from "../../lib/college.js";

test("current format gives batch, branch and USN", () => {
  const s = parseStudentEmail("25ug1byai282@bmsit.in");
  assert.equal(s.batch, 2025);
  assert.equal(s.level, "ug");
  assert.equal(s.branchCode, "ai");
  assert.equal(s.usn, "1BY25AI282");
});

test("older format gives batch, branch and USN", () => {
  const s = parseStudentEmail("1by23cs238@bmsit.in");
  assert.equal(s.batch, 2023);
  assert.equal(s.level, "ug");
  assert.equal(s.branchCode, "cs");
  assert.equal(s.branch, "Computer Science & Engineering");
  assert.equal(s.usn, "1BY23CS238");
});

test("the older format is read whatever the letter case", () => {
  assert.equal(parseStudentEmail("1BY23CS238@BMSIT.IN")?.usn, "1BY23CS238");
});

test("other emails are not read as students", () => {
  for (const e of ["someone@gmail.com", "1by23cs238@bmsce.ac.in", "1by23@bmsit.in", "", null]) {
    assert.equal(parseStudentEmail(e), null, String(e));
  }
});
