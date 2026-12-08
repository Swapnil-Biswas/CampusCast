"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { isCollegeEmail, COLLEGE_EMAIL_ERROR } from "../../lib/college";
import { homeFor } from "../../lib/profile";
import { emailFailure, isEmailSendError, signInFailure } from "../../lib/authMessages";
import { NOT_CONFIGURED_MESSAGE } from "../../lib/supabase/config";
import { ID_TYPES, checkIdPhoto, cleanCode, isCode, readFacultySignup, readSignup, signupKind } from "../../lib/auth/signup";

const NOT_CONFIGURED = NOT_CONFIGURED_MESSAGE;

function readCredentials(formData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  return { email, password };
}

// ---------- One-step sign-up ----------
// Step 1 (sendSignupCode): check every field, create the account and email a 6-digit code.
// Step 2 (finishSignup), on the same page: check the code, then save the details, mobile number and ID card photo
// and send the student for admin verification. The ID photo is sent only in step 2, so it uploads once.
// Faculty use the same two steps with fewer fields (no year or section), plus their staff ID card; the form sends kind=faculty.
const readFor = (formData) => {
  const get = (k) => formData.get(k);
  return signupKind(formData.get("kind")) === "faculty" ? readFacultySignup(get) : readSignup(get);
};

export async function sendSignupCode(formData) {
  const { values, password, errors } = readFor(formData);
  if (errors.length) return { error: errors[0] };

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };
  if (!(await isCollegeEmail(supabase, values.email))) return { error: COLLEGE_EMAIL_ERROR };

  const origin = (await headers()).get("origin");
  const { data, error } = await supabase.auth.signUp({
    email: values.email,
    password,
    options: { data: { full_name: values.fullName }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) {
    if (isEmailSendError(error)) {
      console.error("[sendSignupCode]", error.status, error.code, error.message);
      return { error: emailFailure(error) };
    }
    // The database trigger rejects non-college emails with a generic "Database error".
    return { error: /database error/i.test(error.message) ? COLLEGE_EMAIL_ERROR : error.message };
  }
  // Email confirmation is turned off in Supabase: already signed in, no code needed.
  if (data.session) return { ok: true, signedIn: true };
  // Supabase answers this way, and sends nothing, when the address already has a confirmed account.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: "This email already has a CampusCast account. Sign in instead, or use “Forgot password?”.", existing: true };
  }
  return { ok: true, email: values.email };
}

export async function resendSignupCode(email) {
  const address = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return { error: "Enter your college email." };
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };
  const origin = (await headers()).get("origin");
  const { error } = await supabase.auth.resend({ type: "signup", email: address, options: { emailRedirectTo: `${origin}/auth/callback` } });
  if (error) {
    console.error("[resendSignupCode]", error.status, error.code, error.message);
    return { error: emailFailure(error) };
  }
  return { ok: `A new code is on its way to ${address}. Use the newest email, and check spam.` };
}

export async function finishSignup(formData) {
  const faculty = signupKind(formData.get("kind")) === "faculty";
  const { values, password, errors } = readFor(formData);
  if (errors.length) return { error: errors[0] };
  const photo = formData.get("id_front");
  const photoError = checkIdPhoto(photo);
  if (photoError) return { error: photoError };
  const code = cleanCode(formData.get("code"));

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  // Signed in already (email confirmation off, or the code was checked on an earlier try)? Then no code is needed.
  let { data: { user } } = await supabase.auth.getUser();
  if (!user || user.email?.toLowerCase() !== values.email) {
    if (!isCode(code)) return { error: "Enter the code from the email (numbers only)." };
    let r = await supabase.auth.verifyOtp({ email: values.email, token: code, type: "signup" });
    if (r.error) r = await supabase.auth.verifyOtp({ email: values.email, token: code, type: "email" });
    if (r.error || !r.data?.user) return { error: "That code is wrong or has expired. Check the newest email, or send a new code." };
    user = r.data.user;
    // The password typed last is the one that counts, even if the details were changed after the first code.
    const { error: pwError } = await supabase.auth.updateUser({ password });
    if (pwError && pwError.code !== "same_password") console.error("[finishSignup] password", pwError.code, pwError.message);
  }

  const path = `${user.id}/front-${Date.now()}.${ID_TYPES[photo.type]}`;
  const { error: upError } = await supabase.storage.from("id-cards").upload(path, photo, { contentType: photo.type });
  if (upError) return { error: `Your email is confirmed, but the ID card photo didn't upload (${upError.message}). Please try again.` };

  if (faculty) {
    const { error: phoneError } = await supabase.rpc("set_my_phone", { p_phone: values.phone });
    if (phoneError) return { error: phoneError.message };
    const { error } = await supabase.rpc("submit_faculty_verification", { p_full_name: values.fullName, p_branch: values.branch, p_id_card_front: path });
    if (error) return { error: error.code === "PGRST202" ? "Faculty sign-up isn't switched on yet. Please try again later." : error.message };
    redirect("/verify");
  }

  const { error: phoneError } = await supabase.rpc("set_my_phone", { p_phone: values.phone });
  if (phoneError && phoneError.code !== "PGRST202") return { error: phoneError.message };
  if (phoneError) console.error("[finishSignup] set_my_phone is missing: run supabase/dashboard-37-signup-phone.sql");

  const { error } = await supabase.rpc("submit_verification", {
    p_full_name: values.fullName, p_branch: values.branch, p_year: values.year,
    p_id_card_front: path, p_id_card_back: null, p_batch: values.batch, p_usn: values.usn,
  });
  if (error) return { error: error.message };
  await supabase.rpc("set_my_section", { p_section: values.section });

  redirect("/verify");
}

export async function signIn(_prev, formData) {
  const { email, password } = readCredentials(formData);
  if (!email || !password) return { error: "Enter your email and password.", email };

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED, email };

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code !== "invalid_credentials") console.error("[signIn]", error.status, error.code, error.message);
    return { ...signInFailure(error), email };
  }
  redirect(await homeFor(supabase, data.user.id));
}

// A new confirmation link, for people whose first one never arrived, expired or was already used.
export async function resendConfirmation(_prev, formData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email address." };
  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  const origin = (await headers()).get("origin");
  const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  if (error) {
    console.error("[resendConfirmation]", error.status, error.code, error.message);
    return { error: emailFailure(error) };
  }
  return { ok: `If ${email} is waiting to be confirmed, a new link is on its way. Open the newest email, and check spam.` };
}

// ---------- Forgot password ----------
// The reset link goes to /auth/callback (already in Supabase's Redirect URLs).
// This cookie tells the callback the link is a password reset, not a sign-up confirmation.
const RESET_REQUESTED = "cc_reset_requested";
const RECOVERY = "cc_recovery";
const cookieOpts = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" };

export async function requestPasswordReset(_prev, formData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email address.", email };

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED, email };
  if (!(await isCollegeEmail(supabase, email))) return { error: COLLEGE_EMAIL_ERROR, email };

  const origin = (await headers()).get("origin");
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback` });
  if (error) {
    // Supabase doesn't error for unknown emails, so any error here is a real sending problem.
    console.error("[requestPasswordReset]", error.status, error.code, error.message);
    if (error.status === 429) {
      return { error: "Too many reset emails were sent. Please wait a minute and try again.", email };
    }
    return { error: "We couldn't send the email right now. Please try again in a few minutes.", email };
  }
  (await cookies()).set(RESET_REQUESTED, "1", { ...cookieOpts, maxAge: 60 * 60 });

  // Same message whether or not the account exists, so the form can't be used to look up who has signed up.
  return { ok: true, email };
}

// Reset with the code from the email (the {{ .Token }} in the Reset Password email template).
// Works on any device, unlike the link.
export async function resetWithCode(_prev, formData) {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const code = String(formData.get("code") || "").replace(/\s+/g, "");
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm") || "");
  if (!/^\d{6,10}$/.test(code)) return { error: "Enter the code from the email (numbers only)." };
  if (password.length < 8) return { error: "Use at least 8 characters for your new password." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const supabase = await createClient();
  if (!supabase) return { error: NOT_CONFIGURED };

  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "recovery" });
  if (error || !data?.user) {
    return { error: "That code is wrong or has expired. Check the latest email, or send a new code." };
  }

  const { error: updateError } = await supabase.auth.updateUser({ password });
  if (updateError) {
    const msg = updateError.code === "same_password"
      ? "Your new password must be different from your old one."
      : updateError.message;
    return { error: msg };
  }
  (await cookies()).delete(RESET_REQUESTED);
  redirect(await homeFor(supabase, data.user.id));
}

export async function updatePassword(_prev, formData) {
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm") || "");
  if (password.length < 8) return { error: "Use at least 8 characters for your new password." };
  if (password !== confirm) return { error: "The two passwords don't match." };

  const jar = await cookies();
  const supabase = await createClient();
  const { data: { user } } = supabase ? await supabase.auth.getUser() : { data: {} };
  if (!user || !jar.get(RECOVERY)) {
    return { error: "This reset link has expired. Please request a new one.", expired: true };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    const msg = error.code === "same_password"
      ? "Your new password must be different from your old one."
      : error.message;
    return { error: msg };
  }
  jar.delete(RECOVERY);
  redirect(await homeFor(supabase, user.id));
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}
