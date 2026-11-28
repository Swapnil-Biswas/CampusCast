"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSuper, requireVerified } from "../../../../lib/dash/ctx";
import { circularPoster } from "../../../../lib/circulars/access";
import { isUuid } from "../../../../lib/hackathons/validate";
import { aiConfig } from "../../../../lib/exams/config";
import { sniffFile } from "../../../../lib/exams/pdf";
import { STALE_PROCESSING_MS } from "../../../../lib/exams/constants";
import { clean } from "../../../../lib/exams/normalize";
import { publishIssues, validateCircular } from "../../../../lib/circulars/validate";
import { applyCircularPatch, describeApplyFailure, planCircularApply } from "../../../../lib/circulars/plan";

const BUCKET = "circular-files";
const HEX64 = /^[0-9a-f]{64}$/;
const UPLOADS_PER_HOUR = 30;   // a simple guard on AI cost
const message = (e) => (e?.message ? String(e.message).slice(0, 240) : "Something went wrong.");

// Every action below runs as the signed-in person. Row-level security decides what they may touch.
async function poster() {
  const ctx = await requireVerified();
  const access = await circularPoster(ctx.supabase, ctx.user.id, ctx.isSuper);
  if (!access.ready) return { error: "The database is not set up for this yet: run supabase/dashboard-14-circulars.sql in the Supabase SQL editor." };
  if (!access.canPost) return { error: "You have not been given a department to post circulars for. Ask the central admin." };
  return { ctx, allowed: access.departments.map((d) => d.name) };
}
const refresh = (id) => {
  revalidatePath("/dashboard"); revalidatePath("/dashboard/department"); revalidatePath("/dashboard/department/manage"); revalidatePath("/dashboard/calendar");
  if (id) revalidatePath(`/dashboard/department/${id}`);
};
// The departments chosen on the upload screen: { depts: [...] } or, for the central admin, { allDepts: true }.
function chosenAudience(p, { depts, allDepts }) {
  if (allDepts) return p.ctx.isSuper ? { value: null } : { error: "Only the central admin can post to every department." };
  const list = [...new Set((Array.isArray(depts) ? depts : []).filter((d) => typeof d === "string"))];
  if (!list.length) return { error: "Choose the department this circular is for." };
  if (list.some((d) => !p.allowed.includes(d))) return { error: "You can only post for your own departments." };
  return { value: list };
}

export async function checkCircularDuplicate(sha256) {
  const p = await poster();
  const sha = String(sha256 || "").toLowerCase();
  if (p.error || !HEX64.test(sha)) return { duplicates: [] };
  const { data } = await p.ctx.supabase.rpc("circular_find_duplicates", { p_sha256: sha });
  return { duplicates: (data || []).map((d) => ({ id: d.circular_id, title: d.title, status: d.status })) };
}

// Called after the browser has uploaded the file straight into storage. Checks the file, then creates the DRAFT
// circular, its document row and a queued reading. The browser then starts the reading (/api/circulars/extract).
export async function registerCircularUpload({ path, filename, depts, allDepts, allowDuplicate = false }) {
  const p = await poster();
  if (p.error) return { error: p.error };
  const { supabase, user } = p.ctx;

  const folder = `${user.id}/`;
  if (typeof path !== "string" || !path.startsWith(folder) || !/^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/i.test(path.slice(folder.length))) return { error: "Invalid upload." };
  // A file that is already attached to a circular is never removed by a failed second registration.
  const { count: used } = await supabase.from("circular_documents").select("id", { count: "exact", head: true }).eq("storage_path", path);
  if (used) return { error: "That upload is already saved." };
  const fail = async (error) => { await supabase.storage.from(BUCKET).remove([path]); return { error }; };
  const audience = chosenAudience(p, { depts, allDepts });
  if (audience.error) return fail(audience.error);

  const since = new Date(Date.now() - 3600e3).toISOString();
  const { count } = await supabase.from("circular_documents").select("id", { count: "exact", head: true }).eq("uploaded_by", user.id).gte("created_at", since);
  if ((count || 0) >= UPLOADS_PER_HOUR) return fail("Too many uploads in the last hour. Please try again later.");

  // Read the stored file back and check it on the server: never trust what the browser says about it.
  const { data: file, error: dlErr } = await supabase.storage.from(BUCKET).download(path);
  if (dlErr || !file) return { error: "The upload was not found. Please try again." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const sniff = sniffFile(bytes);
  if (!sniff.ok) return fail(sniff.message);
  if (!path.toLowerCase().endsWith(`.${sniff.ext}`)) return fail("The file does not match its type. Please upload it again.");
  const sha = createHash("sha256").update(bytes).digest("hex");

  const { data: dups } = await supabase.rpc("circular_find_duplicates", { p_sha256: sha });
  if (dups?.length && !allowDuplicate) return fail("This exact file has already been uploaded.");

  const name = clean(String(filename || "circular"), 160) || "circular";
  const title = clean(name.replace(/\.(pdf|jpe?g|png|webp)$/i, "").replace(/[_-]+/g, " "), 140);
  const { data: c, error: cErr } = await supabase.from("circulars")
    .insert({ title: title.length >= 3 ? title : "Untitled circular", audience_depts: audience.value, status: "draft" })
    .select("id").single();
  if (cErr) return fail(message(cErr));
  const undo = async (e) => { await supabase.from("circulars").delete().eq("id", c.id); return fail(message(e)); };

  const { data: doc, error: dErr } = await supabase.from("circular_documents")
    .insert({ circular_id: c.id, storage_path: path, original_filename: name, mime_type: sniff.mime, size_bytes: bytes.length, sha256: sha, page_count: sniff.pageCount, uploaded_by: user.id })
    .select("id").single();
  if (dErr) return undo(dErr);
  const { data: ex, error: xErr } = await supabase.from("circular_extractions").insert({ document_id: doc.id, status: "queued", model: aiConfig().model }).select("id").single();
  if (xErr) return undo(xErr);
  refresh();
  return { circularId: c.id, documentId: doc.id, extractionId: ex.id };
}

// A failed (or stuck) reading gets a fresh attempt. The old row stays as the record of what happened.
export async function retryCircularExtraction(extractionId) {
  const p = await poster();
  if (p.error) return { error: p.error };
  if (!isUuid(extractionId)) return { error: "Invalid request." };
  const { supabase } = p.ctx;
  const { data: old } = await supabase.from("circular_extractions").select("id, document_id, status, attempt, started_at").eq("id", extractionId).maybeSingle();
  if (!old) return { error: "That reading was not found." };
  const stuck = old.status === "processing" && old.started_at && Date.now() - new Date(old.started_at).getTime() > STALE_PROCESSING_MS;
  if (old.status !== "failed" && !stuck) return { error: "Only a failed reading can be retried." };
  const { data: next, error } = await supabase.from("circular_extractions")
    .insert({ document_id: old.document_id, status: "queued", attempt: (old.attempt || 1) + 1, model: aiConfig().model }).select("id").single();
  if (error) return { error: message(error) };
  return { extractionId: next.id };
}

// Fills the form again from the saved AI reading (no new AI call). It replaces what is in the form, so the editor asks first.
export async function reapplyCircularReading(circularId) {
  const p = await poster();
  if (p.error) return { error: p.error };
  if (!isUuid(circularId)) return { error: "Invalid request." };
  const { supabase } = p.ctx;
  const { data: c } = await supabase.from("circulars").select("id, status, audience_depts, details").eq("id", circularId).maybeSingle();
  if (!c) return { error: "That circular was not found." };
  if (c.status !== "draft") return { error: "Only a draft can be filled again." };
  const { data: docs } = await supabase.from("circular_documents").select("id").eq("circular_id", circularId);
  const ids = (docs || []).map((d) => d.id);
  if (!ids.length) return { error: "There is no uploaded file to read." };
  const { data: exs } = await supabase.from("circular_extractions").select("id, result, field_meta, created_at").in("document_id", ids).eq("status", "completed").order("created_at", { ascending: false }).limit(1);
  const ex = exs?.[0];
  if (!ex?.result) return { error: "The circular has not been read successfully yet." };
  const { warnings = [], ...result } = ex.result;
  const fieldMeta = Object.fromEntries(Object.entries(ex.field_meta || {}).filter(([k]) => !k.startsWith("_")));
  const plan = planCircularApply(c, { result, warnings, fieldMeta }, { extractionId: ex.id, force: true });
  const done = await applyCircularPatch(supabase, circularId, plan.patch);
  await supabase.from("circular_extractions").update({ field_meta: done.ok ? fieldMeta : { ...fieldMeta, _applyError: describeApplyFailure(done.failed).slice(0, 400) } }).eq("id", ex.id);
  refresh(circularId);
  if (!done.ok) return { error: describeApplyFailure(done.failed) };
  return { ok: true };
}

// A new, empty draft for someone who has no file to upload.
export async function createBlankCircular({ depts, allDepts }) {
  const p = await poster();
  if (p.error) return { error: p.error };
  const audience = chosenAudience(p, { depts, allDepts });
  if (audience.error) return { error: audience.error };
  const { data, error } = await p.ctx.supabase.from("circulars").insert({ audience_depts: audience.value, status: "draft" }).select("id").single();
  if (error) return { error: message(error) };
  refresh();
  return { circularId: data.id };
}

// Save everything on the editor. `data` is the form; it is validated here again.
export async function saveCircular({ id, data }) {
  const p = await poster();
  if (p.error) return { error: p.error };
  if (!isUuid(id)) return { error: "Invalid request." };
  const { supabase, isAdmin, isSuper } = p.ctx;
  const { data: current } = await supabase.from("circulars").select("id, status, urgency, details").eq("id", id).maybeSingle();
  if (!current) return { error: "That circular was not found." };
  const v = validateCircular(data, { allowed: p.allowed, isSuper, isAdmin, wasUrgency: current.urgency });
  if (!v.ok) return { error: v.errors[0], errors: v.errors };
  if (current.status === "published" && !v.patch.summary) return { error: "A published circular needs a summary." };
  const { data: saved, error } = await supabase.from("circulars").update({ ...v.patch, details: { ...(current.details || {}), ...v.details } }).eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!saved?.length) return { error: "You cannot edit this circular." };
  refresh(id);
  return { ok: true };
}

// Publish or withdraw. Publishing needs no approval: the teacher does it directly.
export async function setCircularStatus({ id, status }) {
  const p = await poster();
  if (p.error) return { error: p.error };
  if (!isUuid(id) || !["published", "withdrawn"].includes(status)) return { error: "Invalid request." };
  const { supabase } = p.ctx;
  const { data: c } = await supabase.from("circulars").select("*").eq("id", id).maybeSingle();
  if (!c) return { error: "That circular was not found." };
  if (status === "published") {
    const { blocking } = publishIssues(c);
    if (blocking.length) return { error: blocking[0], errors: blocking };
  }
  const { data: saved, error } = await supabase.from("circulars").update({ status }).eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!saved?.length) return { error: "You cannot change this circular." };
  refresh(id);
  return { ok: true };
}

// "Reaches N students" while the audience is being chosen.
export async function circularReach({ depts, allDepts, years }) {
  const p = await poster();
  if (p.error) return { count: null };
  const audience = chosenAudience(p, { depts, allDepts });
  if (audience.error) return { count: null };
  const { data, error } = await p.ctx.supabase.rpc("circular_audience_size", { p_depts: audience.value, p_years: years?.length ? years.map(Number) : null });
  return { count: error ? null : data };
}

// Remove a draft or a withdrawn circular, with its files.
export async function removeCircular(id) {
  const p = await poster();
  if (p.error) return { error: p.error };
  if (!isUuid(id)) return { error: "Invalid request." };
  const { supabase } = p.ctx;
  const { data: c } = await supabase.from("circulars").select("id, status").eq("id", id).maybeSingle();
  if (!c) return { error: "That circular was not found." };
  if (c.status === "published") return { error: "Withdraw a published circular before removing it." };
  const { data: docs } = await supabase.from("circular_documents").select("storage_path").eq("circular_id", id);
  const paths = (docs || []).map((d) => d.storage_path);
  const { data: gone, error } = await supabase.from("circulars").delete().eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!gone?.length) return { error: "You cannot remove this circular." };
  // A colleague's file can only be removed by its uploader or the central admin; storage ignores the rest.
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  refresh();
  return { ok: true };
}

// The central admin chooses which departments a teacher posts circulars for (none = cannot post).
export async function setCircularAccess({ userId, depts }) {
  const { supabase } = await requireSuper();   // the database checks this again
  if (!isUuid(userId)) return { error: "Invalid request." };
  const list = [...new Set((Array.isArray(depts) ? depts : []).filter((d) => typeof d === "string"))].slice(0, 20);
  const { error } = await supabase.rpc("set_circular_depts", { p_user: userId, p_depts: list });
  if (error) return { error: message(error) };
  revalidatePath("/dashboard/admin/people");
  return { ok: true };
}
