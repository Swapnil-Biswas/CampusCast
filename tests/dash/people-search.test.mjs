import test from "node:test";
import assert from "node:assert/strict";
import { peopleQuery } from "../../lib/dash/people-search.js";

test("a name from the search box is cleaned before searching people", () => {
  assert.equal(peopleQuery("  Ravi   Kumar Yadav "), "Ravi Kumar Yadav");
  assert.equal(peopleQuery("ravi%,(x)"), "ravi x");
  assert.equal(peopleQuery("a"), "", "one letter is too short");
  assert.equal(peopleQuery("123"), "", "numbers alone are not a name");
  assert.equal(peopleQuery(""), "");
  assert.equal(peopleQuery("x".repeat(100)).length, 60);
});
