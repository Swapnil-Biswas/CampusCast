"use server";
import { revalidatePath } from "next/cache";
import { requireVerified } from "../../../lib/dash/ctx";
import { SECTIONS } from "../../../lib/routine/routine";

// Lets a verified student pick (or change) their section, which decides their class routine.
export async function setMySection(section) {
  const { supabase } = await requireVerified();
  const value = String(section || "").toUpperCase();
  if (!SECTIONS.includes(value)) return { error: "Pick a section from the list." };
  const { error } = await supabase.rpc("set_my_section", { p_section: value });
  if (error) return { error: error.message };
  revalidatePath("/dashboard/calendar");
  return { ok: true };
}
