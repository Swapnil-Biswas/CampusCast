// Creating, saving, publishing, taking back and deleting hand-written posts. Every call runs as the signed-in person,
// so the row-level rules of dashboard-16 decide what they may change. The checks here only give clear messages.
import { validatePost } from "./core.js";

export const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ""));
const message = (e) => (e?.message ? String(e.message).slice(0, 240) : "Something went wrong.");

export async function canPost(supabase, kind) {
  const { data, error } = await supabase.rpc(kind.canPost);
  return !error && data === true;
}

// A new, empty draft. Nothing is filled in for the person: they type every field.
export async function createDraft(supabase, kind, userId) {
  const { data, error } = await supabase.from(kind.table).insert({ author_id: userId, status: "draft" }).select("id").single();
  if (error) return { error: message(error) };
  return { id: data.id };
}

// Saves the form. A published post must stay complete; a draft may be saved half-finished.
export async function saveDraft(supabase, kind, id, data, now = new Date()) {
  if (!isUuid(id)) return { error: "Invalid request." };
  const { data: row } = await supabase.from(kind.table).select("id, status").eq("id", id).maybeSingle();
  if (!row) return { error: "That post was not found." };
  const v = validatePost(kind, data, { publish: row.status === "published", checkDate: false, now });
  if (!v.ok) return { error: v.errors[0], errors: v.errors };
  const { data: saved, error } = await supabase.from(kind.table).update({ ...v.patch, updated_at: now.toISOString() }).eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!saved?.length) return { error: "You cannot edit this post." };
  return { ok: true };
}

// Publishing needs the person's explicit confirmation and a complete, valid post. Taking back to draft needs nothing.
export async function setStatus(supabase, kind, id, status, { confirmed = false, now = new Date() } = {}) {
  if (!isUuid(id) || !["draft", "published"].includes(status)) return { error: "Invalid request." };
  if (status === "published" && confirmed !== true) return { error: "Check the details, then confirm before publishing." };
  const { data: row } = await supabase.from(kind.table).select("*").eq("id", id).maybeSingle();
  if (!row) return { error: "That post was not found." };
  if (status === "published") {
    const v = validatePost(kind, row, { publish: true, now });
    if (!v.ok) return { error: v.errors[0], errors: v.errors };
  }
  const iso = now.toISOString();
  const { data: saved, error } = await supabase.from(kind.table)
    .update({ status, published_at: status === "published" ? iso : null, updated_at: iso }).eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!saved?.length) return { error: "You cannot change this post." };
  return { ok: true };
}

// Only drafts can be deleted. Take a published post back to draft first, so it is never removed by accident.
export async function removePost(supabase, kind, id) {
  if (!isUuid(id)) return { error: "Invalid request." };
  // A published post can be deleted too (the page asks first). Row-level security decides who may: its author or an admin.
  const { data: row } = await supabase.from(kind.table).select("id, status, source_path").eq("id", id).maybeSingle();
  if (!row) return { error: "That post was not found." };
  const { data: gone, error } = await supabase.from(kind.table).delete().eq("id", id).select("id");
  if (error) return { error: message(error) };
  if (!gone?.length) return { error: "You cannot remove this post." };
  // The document it was read from, if any. Housekeeping: the post is already gone, so a failure here is ignored.
  if (row.source_path) { try { await supabase.storage.from("opportunity-files").remove([row.source_path]); } catch { /* ignore */ } }
  return { ok: true };
}
