"use server";
import { revalidatePath } from "next/cache";
import { getPublisher } from "../../../../lib/dash/ctx";
import { detailCount, findHackathons, FORM_TOTAL, MIN_DETAILS } from "../../../../lib/hackathons/finder";
import { fillFoundDetails } from "../../../../lib/hackathons/details";
import { aiConfig } from "../../../../lib/exams/config";
import { isUuid, publishIssues } from "../../../../lib/hackathons/validate";

// The hackathon finder's drafts. Only a central admin reviews them (they belong to no club).
async function admin() {
  const ctx = await getPublisher();
  return ctx.isAdmin ? ctx : null;
}
const refresh = () => { revalidatePath("/dashboard/hackathons"); revalidatePath("/dashboard/hackathons/manage"); };
const ids = (list) => [...new Set((Array.isArray(list) ? list : []).filter(isUuid))].slice(0, 200);

/** Runs the finder now (the same as the daily job) and saves what it finds as drafts. */
export async function findHackathonsNow() {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const started = Date.now();
  const { items, report } = await findHackathons();
  const { data: added, error } = await ctx.supabase.rpc("hackathon_finder_save", { p_secret: "", p_items: items });
  if (error) return { error: /function .*does not exist|schema cache/i.test(error.message) ? "Run supabase/dashboard-32-hackathon-finder.sql in Supabase first." : error.message };
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  await ctx.supabase.rpc("hackathon_finder_log", { p_secret: "", p_found: items.length, p_added: added || 0, p_report: report, p_seconds: seconds });
  refresh();
  return { ok: true, found: items.length, added: added || 0, report, seconds };
}

/** Fills in the details of the next few found drafts now (the same as the job that runs every 10 minutes). */
export async function fillDetailsNow() {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const providers = aiConfig().providers;
  if (!providers.length) return { error: "No AI key is set on the server (GEMINI_API_KEY or GROQ_API_KEY)." };
  try {
    const results = await fillFoundDetails({ db: ctx.supabase, providers, limit: 3, budgetMs: 40000 });
    refresh();
    return { ok: true, results };
  } catch (e) {
    return { error: /function .*does not exist|schema cache/i.test(e.message) ? "Run the latest supabase/dashboard-32-hackathon-finder.sql in Supabase first." : String(e.message).slice(0, 200) };
  }
}

/** Publishes the ticked drafts. Each is still checked on its own; the ones that cannot be published are reported. */
export async function publishFound({ ids: list, confirmed }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  if (!confirmed) return { error: "Tick the box to confirm you checked them." };
  const chosen = ids(list);
  if (!chosen.length) return { error: "Tick at least one hackathon." };
  const { data: rows } = await ctx.supabase.from("hackathons").select("*").in("id", chosen).eq("status", "draft").not("source", "is", null);
  const results = [];
  for (const h of rows || []) {
    const { blocking } = publishIssues(h);
    if (blocking.length) { results.push({ id: h.id, ok: false, error: blocking[0] }); continue; }
    const n = detailCount(h);
    if (n < MIN_DETAILS) { results.push({ id: h.id, ok: false, error: `Only ${n} of ${FORM_TOTAL} details: at least ${MIN_DETAILS} are needed.` }); continue; }
    if (new Date(h.deadline || h.starts_at).getTime() <= Date.now()) { results.push({ id: h.id, ok: false, error: "Registration has already closed." }); continue; }
    const { error } = await ctx.supabase.from("hackathons").update({ status: "published" }).eq("id", h.id);
    results.push({ id: h.id, ok: !error, error: error?.message || null });
  }
  refresh();
  return { ok: true, results, published: results.filter((r) => r.ok).length };
}

/** Removes the ticked drafts and remembers them, so the finder never adds them again. */
export async function discardFound({ ids: list }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const chosen = ids(list);
  if (!chosen.length) return { error: "Tick at least one hackathon." };
  const { data: removed, error } = await ctx.supabase.rpc("hackathon_finder_discard", { p_ids: chosen });
  if (error) return { error: error.message };
  refresh();
  return { ok: true, removed: removed || 0 };
}
