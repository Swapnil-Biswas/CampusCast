"use server";
import { revalidatePath } from "next/cache";
import { requireVerified } from "../../lib/dash/ctx";
import { cleanDetails, passwordProblem } from "../../lib/profile-details/details";

const fail = (e) => ({ error: e?.message || String(e) });
const list = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12);

export async function saveProfile({ bio, skills, interests, section }) {
  const { supabase } = await requireVerified();
  const { error } = await supabase.rpc("update_my_profile", { p_bio: String(bio || "").slice(0, 400), p_skills: list(skills), p_interests: list(interests), p_section: String(section || "").slice(0, 10) });
  if (error) return fail(error);
  revalidatePath("/dashboard/profile");
  return { ok: true };
}

export async function saveDetails(input) {
  const { supabase, user } = await requireVerified();
  const { values, error: problem } = cleanDetails(input);
  if (problem) return { error: problem };
  const { error } = await supabase.from("student_details").upsert({ user_id: user.id, ...values, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return fail(error);
  revalidatePath("/dashboard/profile");
  return { ok: true };
}

// The browser has already uploaded (or is removing) the picture; this records which it is.
export async function setPhoto(has) {
  const { supabase, user } = await requireVerified();
  const path = `${user.id}/avatar.jpg`;
  if (!has) {
    const { error } = await supabase.storage.from("avatars").remove([path]);
    if (error) return fail(error);
  }
  const { error } = await supabase.from("student_details").upsert({ user_id: user.id, photo_path: has ? path : null, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return fail(error);
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function changePassword({ current, next, confirm }) {
  const { supabase, user } = await requireVerified();
  const problem = passwordProblem({ current, next, confirm });
  if (problem) return { error: problem };
  // Proves it is really them, not someone at a screen that was left signed in.
  const { error: wrong } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (wrong) return { error: wrong.status === 429 ? "Too many tries. Please wait a minute and try again." : "Your current password isn't right." };
  const { error } = await supabase.auth.updateUser({ password: next });
  return error ? fail(error) : { ok: true };
}

export async function savePrefs(v) {
  const { supabase, user } = await requireVerified();
  const hr = (x) => (x === "" || x == null ? null : Math.min(23, Math.max(0, Number(x))));
  const qs = hr(v.quiet_start), qe = hr(v.quiet_end);
  const { error } = await supabase.from("notification_prefs").upsert({
    user_id: user.id, in_app: true, email: !!v.email, push: !!v.push, digest: !!v.digest, urgent_overrides_quiet: !!v.urgent_overrides_quiet, messages: v.messages !== false, clubs: v.clubs !== false,
    quiet_start: qs != null && qe != null ? qs : null, quiet_end: qs != null && qe != null ? qe : null,
  }, { onConflict: "user_id" });
  if (error) return fail(error);
  revalidatePath("/dashboard/notifications/settings");
  return { ok: true };
}

// The browser hands over its push address; it is stored against this student only.
export async function savePushSubscription(sub) {
  const { supabase, user } = await requireVerified();
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return { error: "That browser did not give a valid push address." };
  const { error } = await supabase.from("push_subscriptions").upsert(
    { user_id: user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, { onConflict: "endpoint" });
  if (error) return fail(error);
  revalidatePath("/dashboard/notifications/settings");
  return { ok: true };
}

export async function removePushSubscription(endpoint) {
  const { supabase, user } = await requireVerified();
  const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
  if (error) return fail(error);
  revalidatePath("/dashboard/notifications/settings");
  return { ok: true };
}

export async function sendTestAlert() {
  const { supabase } = await requireVerified();
  const { error } = await supabase.rpc("send_test_alert");
  return error ? fail(error) : { ok: true };
}
