// What to tell someone when signing in, signing up or opening an email link goes wrong. No imports, so the tests can load it.

const rateLimited = (e) => e?.status === 429 || /rate.?limit|too many/i.test(`${e?.code || ""} ${e?.message || ""}`);

export function signInFailure(error) {
  if (error?.code === "email_not_confirmed") {
    return { error: "Your email isn't confirmed yet. Open the link we emailed you (check spam too), or send a new one below.", unconfirmed: true };
  }
  if (rateLimited(error)) return { error: "Too many tries. Please wait a minute and try again." };
  if (error?.code === "invalid_credentials" || error?.status === 400) {
    return { error: "That email and password don't match. If you've forgotten it, use “Forgot password?”." };
  }
  return { error: "We couldn't reach the sign-in service. Please try again in a moment." };
}

export function emailFailure(error) {
  if (rateLimited(error)) return "Too many emails were sent just now. Please wait a few minutes and try again.";
  return "We couldn't send the email right now. Please try again in a few minutes.";
}

export const isEmailSendError = (error) => rateLimited(error) || /sending .*(email|mail)/i.test(error?.message || "");

// Where a failed email link goes. A one-time code only reaches us after Supabase has accepted the link,
// so a failure there usually means it was opened on a different phone or browser from the one used to sign up:
// the email is confirmed and the person only needs to sign in.
export function failedLinkPath({ hasCode, isReset }) {
  if (isReset) return "forgot-password?error=link";
  return hasCode ? "signin?confirmed=1" : "signin?error=link";
}

export function signInNotice({ error, confirmed } = {}) {
  if (confirmed === "1") {
    return { ok: true, text: "Your email link worked. Sign in below with your password. (Resetting a password? Use “Forgot password?” to get a code.)" };
  }
  if (error === "link") {
    return { ok: false, text: "That link has already been used or has expired. Try signing in: your email may already be confirmed. If it isn't, you can send a new link after signing in fails." };
  }
  return null;
}
