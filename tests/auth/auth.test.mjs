import test from "node:test";
import assert from "node:assert/strict";
import { emailFailure, failedLinkPath, isEmailSendError, signInFailure, signInNotice } from "../../lib/authMessages.js";

test("an unconfirmed email is offered a new link", () => {
  assert.equal(signInFailure({ code: "email_not_confirmed", status: 400 }).unconfirmed, true);
});

test("only wrong credentials are reported as a wrong password", () => {
  assert.match(signInFailure({ code: "invalid_credentials", status: 400 }).error, /don't match/);
  assert.match(signInFailure({ status: 429 }).error, /wait/);
  assert.match(signInFailure({ status: 500, message: "boom" }).error, /couldn't reach/);
});

test("email sending problems are recognised", () => {
  assert.equal(isEmailSendError({ message: "Error sending confirmation email", status: 500 }), true);
  assert.equal(isEmailSendError({ code: "over_email_send_rate_limit" }), true);
  assert.equal(isEmailSendError({ message: "Database error saving new user" }), false);
  assert.match(emailFailure({ status: 429 }), /Too many/);
});

test("a link opened on another device leads to sign-in, not to signing up again", () => {
  assert.equal(failedLinkPath({ hasCode: true, isReset: false }), "signin?confirmed=1");
  assert.equal(failedLinkPath({ hasCode: false, isReset: false }), "signin?error=link");
  assert.equal(failedLinkPath({ hasCode: true, isReset: true }), "forgot-password?error=link");
  assert.equal(signInNotice({ confirmed: "1" }).ok, true);
  assert.equal(signInNotice({ error: "link" }).ok, false);
  assert.equal(signInNotice({}), null);
});
