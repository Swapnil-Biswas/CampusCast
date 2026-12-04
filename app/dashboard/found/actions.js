"use server";
import { revalidatePath } from "next/cache";
import { requireVerified } from "../../../lib/dash/ctx";
import { PHOTO_BUCKET, STATUSES, validPhotoPath, validateItem } from "../../../lib/found/validate";

const fail = (e) => ({ error: e?.message || "Something went wrong." });
const refresh = () => { revalidatePath("/dashboard/found"); revalidatePath("/dashboard"); };

// The photo is uploaded by the browser first; this saves the post. If saving fails, the photo is removed again.
export async function createFoundItem(input) {
  const { supabase, user } = await requireVerified();
  const v = validateItem(input, user.id);
  if (v.error) {
    // Do not keep a photo that was uploaded for a post that was not saved.
    if (validPhotoPath(input?.photoPath, user.id)) await supabase.storage.from(PHOTO_BUCKET).remove([input.photoPath]);
    return { error: v.error };
  }
  const { data, error } = await supabase.from("found_items").insert(v.value).select("id").single();
  if (error) {
    await supabase.storage.from(PHOTO_BUCKET).remove([v.value.photo_path]);
    return fail(error);
  }
  refresh();
  return { ok: true, id: data.id };
}

// The poster marks an item as returned, or opens it again. Only the status can change (the database enforces this).
export async function setFoundStatus(id, status) {
  const { supabase } = await requireVerified();
  if (!STATUSES.includes(status)) return { error: "Unknown status." };
  const { error } = await supabase.from("found_items").update({ status }).eq("id", id);
  if (error) return fail(error);
  refresh();
  return { ok: true };
}

// The poster deletes their own post, and its photo with it.
export async function deleteFoundItem(id) {
  const { supabase, user } = await requireVerified();
  const { data: item } = await supabase.from("found_items").select("photo_path, author_id").eq("id", id).maybeSingle();
  if (!item) return { error: "This post no longer exists." };
  const { error } = await supabase.from("found_items").delete().eq("id", id);
  if (error) return fail(error);
  if (item.author_id === user.id) await supabase.storage.from(PHOTO_BUCKET).remove([item.photo_path]);
  refresh();
  return { ok: true };
}
