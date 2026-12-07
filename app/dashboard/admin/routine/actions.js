"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../../lib/dash/ctx";
import { BRANCHES } from "../../../../lib/college";
import { parseRoutineCsv } from "../../../../lib/routine/routine";

// The department uploads the routine as a CSV. Nothing is saved unless every line is valid.
export async function importRoutine({ department, semester, csv }) {
  const { supabase } = await requireAdmin();
  if (!BRANCHES.includes(department)) return { error: "Pick the department." };
  const sem = Number(semester);
  if (!(Number.isInteger(sem) && sem >= 1 && sem <= 8)) return { error: "Pick the semester (1 to 8)." };
  const text = String(csv || "");
  if (!text.trim()) return { error: "Paste the CSV or choose a file." };
  const { rows, errors } = parseRoutineCsv(text, { department, semester: sem });
  if (errors.length) return { error: errors.join(" ") };
  // Rows for this department and semester are replaced by the upload, so a corrected timetable does not leave old classes behind.
  const { error: delErr } = await supabase.from("class_routine").delete().eq("department", department).eq("semester", sem);
  if (delErr) return { error: delErr.message };
  const { error } = await supabase.from("class_routine").insert(rows.map((r) => ({ ...r, department, semester: sem })));
  if (error) return { error: error.message };
  revalidatePath("/dashboard/calendar");
  return { ok: true, count: rows.length };
}
