"use server";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { getPublisher, requireVerified } from "../../../lib/dash/ctx";
import { isUuid } from "../../../lib/hackathons/validate";
import { MEDIA_BUCKET, STATUS_CHOICES, cleanClubPage, cleanForm, parsePostLink } from "../../../lib/clubs/meta";

// Every action runs as the signed-in person. Row-level security (dashboard-33) decides what they may change.
const fail = (e) => ({ error: e?.message ? String(e.message).replace(/^.*?ERROR:\s*/, "").slice(0, 240) : "Something went wrong." });
const refresh = (slug) => { revalidatePath("/dashboard/clubs"); if (slug) revalidatePath(`/dashboard/clubs/${slug}`); };

async function clubFor(supabase, id) {
  if (!isUuid(id)) return null;
  const { data } = await supabase.from("clubs").select("id, slug, name, logo_path, banner_path").eq("id", id).maybeSingle();
  return data;
}

// ---------- following ----------
export async function followClub(clubId, on) {
  const { supabase, user } = await requireVerified();
  if (!isUuid(clubId)) return { error: "That club was not found." };
  const res = on
    ? await supabase.from("club_follows").upsert({ user_id: user.id, club_id: clubId }, { onConflict: "user_id,club_id", ignoreDuplicates: true })
    : await supabase.from("club_follows").delete().eq("user_id", user.id).eq("club_id", clubId);
  if (res.error) return fail(res.error);
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

// ---------- the club page ----------
export async function saveClubPage(clubId, input) {
  const { supabase, isAdmin } = await getPublisher();
  const club = await clubFor(supabase, clubId);
  if (!club) return { error: "That club was not found." };
  const { row, error } = cleanClubPage(input || {}, { isAdmin });
  if (error) return { error };
  const { data, error: e } = await supabase.from("clubs").update(row).eq("id", clubId).select("slug").maybeSingle();
  if (e) return fail(e.code === "23505" ? { message: "A club with that name already exists." } : e);
  if (!data) return { error: "Only this club's leads and admins can edit its page." };
  refresh(data.slug);
  revalidatePath("/dashboard/admin/clubs");
  return { ok: true };
}

// A logo is cropped to a square. A banner keeps the whole photo (only made smaller): the club page shows the part
// the lead picked (banner_pos), or the whole photo (banner_fit = contain).
const SIZES = { logo: { width: 400, height: 400, fit: "cover", position: "attention" }, banner: { width: 1800, height: 1800, fit: "inside", withoutEnlargement: true } };

function bannerLayout(pos, fit) {
  const n = Math.round(Number(pos));
  return { banner_pos: Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 40, banner_fit: fit === "contain" ? "contain" : "cover" };
}

// A logo or banner: any JPEG, PNG or WebP up to 8 MB, saved as a small WebP.
export async function uploadClubImage(clubId, kind, fd) {
  const { supabase } = await getPublisher();
  if (!SIZES[kind]) return { error: "Unknown picture." };
  const club = await clubFor(supabase, clubId);
  if (!club) return { error: "That club was not found." };
  const file = fd?.get?.("file");
  if (!file || typeof file.arrayBuffer !== "function" || !file.size) return { error: "Choose a picture first." };
  if (file.size > 8 * 1024 * 1024) return { error: "That picture is over 8 MB." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { error: "Use a JPG, PNG or WebP picture." };
  let out;
  try {
    out = await sharp(Buffer.from(await file.arrayBuffer())).rotate()
      .resize(SIZES[kind]).webp({ quality: 82 }).toBuffer();
  } catch { return { error: "That picture could not be read." }; }
  const path = `${club.id}/${kind}-${Date.now()}.webp`;
  const up = await supabase.storage.from(MEDIA_BUCKET).upload(path, out, { contentType: "image/webp", upsert: false });
  if (up.error) return fail(up.error);
  const col = kind === "logo" ? "logo_path" : "banner_path";
  const patch = { [col]: path, ...(kind === "banner" ? bannerLayout(fd.get("pos"), fd.get("fit")) : {}) };
  const { data, error } = await supabase.from("clubs").update(patch).eq("id", club.id).select("id").maybeSingle();
  if (error || !data) {
    await supabase.storage.from(MEDIA_BUCKET).remove([path]);
    return error ? fail(error) : { error: "Only this club's leads and admins can change its pictures." };
  }
  if (club[col]) await supabase.storage.from(MEDIA_BUCKET).remove([club[col]]);
  refresh(club.slug);
  return { ok: true, path };
}

// Moves the banner's visible part, or switches between filling the banner and showing the whole photo.
export async function setBannerLayout(clubId, pos, fit) {
  const { supabase } = await getPublisher();
  const club = await clubFor(supabase, clubId);
  if (!club) return { error: "That club was not found." };
  const { data, error } = await supabase.from("clubs").update(bannerLayout(pos, fit)).eq("id", club.id).select("id").maybeSingle();
  if (error) return fail(error);
  if (!data) return { error: "Only this club's leads and admins can change its banner." };
  refresh(club.slug);
  return { ok: true };
}

export async function removeClubImage(clubId, kind) {
  const { supabase } = await getPublisher();
  const club = await clubFor(supabase, clubId);
  if (!club || !SIZES[kind]) return { error: "That club was not found." };
  const col = kind === "logo" ? "logo_path" : "banner_path";
  const { data, error } = await supabase.from("clubs").update({ [col]: null }).eq("id", club.id).select("id").maybeSingle();
  if (error) return fail(error);
  if (!data) return { error: "Only this club's leads and admins can change its pictures." };
  if (club[col]) await supabase.storage.from(MEDIA_BUCKET).remove([club[col]]);
  refresh(club.slug);
  return { ok: true };
}

// ---------- updates ----------
export async function postClubUpdate(clubId, input) {
  const { supabase, user } = await getPublisher();
  const club = await clubFor(supabase, clubId);
  if (!club) return { error: "That club was not found." };
  const body = String(input?.body || "").trim().slice(0, 2000);
  let embed_url = null;
  if (String(input?.post || "").trim()) {
    const p = parsePostLink(input.post);
    if (!p) return { error: "Paste the link of one Instagram or LinkedIn post (not a profile page)." };
    embed_url = p.url;
  }
  let link_url = String(input?.link || "").trim() || null;
  if (link_url && !/^https?:\/\//i.test(link_url)) link_url = "https://" + link_url;
  if (link_url && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(link_url)) return { error: "The link does not look right." };
  if (!body && !embed_url) return { error: "Write something, or paste a post link." };
  const { error } = await supabase.from("club_posts").insert({ club_id: club.id, author_id: user.id, body, embed_url, link_url });
  if (error) return fail(error.code === "42501" ? { message: "Only this club's leads can post for it." } : error);
  refresh(club.slug);
  return { ok: true };
}

export async function deleteClubUpdate(postId) {
  const { supabase } = await getPublisher();
  if (!isUuid(postId)) return { error: "That update was not found." };
  const { data, error } = await supabase.from("club_posts").delete().eq("id", postId).select("club:clubs(slug)").maybeSingle();
  if (error) return fail(error);
  if (!data) return { error: "Only this club's leads can remove it." };
  refresh(data.club?.slug);
  return { ok: true };
}

export async function pinClubUpdate(postId, pinned) {
  const { supabase } = await getPublisher();
  if (!isUuid(postId)) return { error: "That update was not found." };
  const { data, error } = await supabase.from("club_posts").update({ pinned: Boolean(pinned) }).eq("id", postId).select("club:clubs(slug)").maybeSingle();
  if (error) return fail(error);
  if (!data) return { error: "Only this club's leads can pin it." };
  refresh(data.club?.slug);
  return { ok: true };
}

// ---------- sign-up forms ----------
// A new form needs either a club (recruitment) or an event (registration). Returns { id }.
export async function saveClubForm(formId, input) {
  const { supabase, user } = await getPublisher();
  const { row, error } = cleanForm(input || {});
  if (error) return { error };
  let res;
  if (formId) {
    if (!isUuid(formId)) return { error: "That form was not found." };
    res = await supabase.from("club_forms").update(row).eq("id", formId).select("id").maybeSingle();
  } else if (input.event_id) {
    if (!isUuid(input.event_id)) return { error: "That event was not found." };
    res = await supabase.from("club_forms").insert({ ...row, kind: "event", event_id: input.event_id, created_by: user.id }).select("id").maybeSingle();
  } else {
    if (!isUuid(input.club_id)) return { error: "Pick the club." };
    res = await supabase.from("club_forms").insert({ ...row, kind: "recruitment", club_id: input.club_id, created_by: user.id }).select("id").maybeSingle();
  }
  if (res.error) return fail(res.error.code === "23505" ? { message: "This event already has a registration form." } : res.error.code === "42501" ? { message: "Only the club's leads and admins can do this." } : res.error);
  if (!res.data) return { error: "Only the club's leads and admins can change this form." };
  revalidatePath("/dashboard/clubs", "layout");
  revalidatePath("/dashboard/events", "layout");
  return { ok: true, id: res.data.id };
}

export async function deleteClubForm(formId) {
  const { supabase } = await getPublisher();
  if (!isUuid(formId)) return { error: "That form was not found." };
  const { data, error } = await supabase.from("club_forms").delete().eq("id", formId).select("id").maybeSingle();
  if (error) return fail(error);
  if (!data) return { error: "Only the club's leads and admins can delete it." };
  revalidatePath("/dashboard/clubs", "layout");
  revalidatePath("/dashboard/events", "layout");
  return { ok: true };
}

export async function submitClubForm(formId, answers) {
  const { supabase } = await requireVerified();
  if (!isUuid(formId)) return { error: "That form was not found." };
  const clean = {};
  for (const [k, v] of Object.entries(answers || {})) if (/^[a-z0-9_]{1,30}$/.test(k)) clean[k] = String(v ?? "").slice(0, 2000);
  const { data, error } = await supabase.rpc("submit_club_form", { p_form: formId, p_answers: clean });
  if (error) return fail(error);
  revalidatePath(`/dashboard/clubs/forms/${formId}`);
  return { ok: true, status: data };
}

export async function withdrawClubForm(formId) {
  const { supabase } = await requireVerified();
  if (!isUuid(formId)) return { error: "That form was not found." };
  const { error } = await supabase.rpc("withdraw_club_form", { p_form: formId });
  if (error) return fail(error);
  revalidatePath(`/dashboard/clubs/forms/${formId}`);
  return { ok: true };
}

export async function setEntryStatus(responseId, status, kind) {
  const { supabase } = await getPublisher();
  if (!isUuid(responseId) || !(STATUS_CHOICES[kind] || []).includes(status)) return { error: "That status does not fit this form." };
  const { error } = await supabase.rpc("set_club_form_status", { p_response: responseId, p_status: status });
  if (error) return fail(error);
  return { ok: true };
}
