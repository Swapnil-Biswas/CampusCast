import test from "node:test";
import assert from "node:assert/strict";
import { cleanDetails, passwordProblem } from "../../lib/profile-details/details.js";

const today = new Date("2026-12-07T00:00:00Z");

test("empty details are fine and saved as nothing", () => {
  const { values } = cleanDetails({}, today);
  assert.ok(Object.values(values).every((v) => v === null));
});

test("good details are tidied", () => {
  const { values } = cleanDetails({ gender: "Female", phone: " +91 98765 43210 ", personal_email: "A@B.com", pincode: "560064", admission_year: "2025", date_of_birth: "2007-02-28", blood_group: "Z" }, today);
  assert.equal(values.phone, "+91 98765 43210");
  assert.equal(values.personal_email, "a@b.com");
  assert.equal(values.admission_year, 2025);
  assert.equal(values.blood_group, null);
});

test("wrong details are named", () => {
  for (const bad of [{ phone: "123" }, { parent_phone: "call me" }, { pincode: "56" }, { personal_email: "x" }, { date_of_birth: "2007-02-30" }, { date_of_birth: "2030-01-01" }, { admission_year: "1980" }]) {
    assert.ok(cleanDetails(bad, today).error, JSON.stringify(bad));
  }
});

test("password changes are checked", () => {
  assert.match(passwordProblem({ current: "", next: "abcdefgh", confirm: "abcdefgh" }), /current/);
  assert.match(passwordProblem({ current: "x", next: "short", confirm: "short" }), /8/);
  assert.match(passwordProblem({ current: "x", next: "abcdefgh", confirm: "abcdefgi" }), /match/);
  assert.match(passwordProblem({ current: "abcdefgh", next: "abcdefgh", confirm: "abcdefgh" }), /different/);
  assert.equal(passwordProblem({ current: "x", next: "abcdefgh", confirm: "abcdefgh" }), null);
});
