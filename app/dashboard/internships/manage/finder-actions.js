"use server";
import { revalidatePath } from "next/cache";
import { requireVerified } from "../../../../lib/dash/ctx";
import { findInternships } from "../../../../lib/internships/finder";
import { trustScore } from "../../../../lib/internships/trust";
import { knownCompanies } from "../../../../lib/internships/known";
import { KINDS } from "../../../../lib/opportunities/kinds";
import { isUuid, setStatus } from "../../../../lib/opportunities/manage";

// The internship finder's drafts. Only a central admin reviews them.
async function admin() {
  const ctx = await requireVerified();
  return ctx.isAdmin ? ctx : null;
}
const refresh = () => { revalidatePath("/dashboard/internships"); revalidatePath("/dashboard/internships/manage"); };
const ids = (list) => [...new Set((Array.isArray(list) ? list : []).filter(isUuid))].slice(0, 200);
const missing = (e) => /function .*does not exist|schema cache|column .* does not exist|relation .* does not exist/i.test(e?.message || "");
const RUN_SQL = "Run supabase/dashboard-34-internship-finder.sql in Supabase first.";

/** Runs the finder now (the same as the daily job) and saves what it finds as drafts. */
export async function findInternshipsNow() {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const started = Date.now();
  const { data: boards, error: boardError } = await ctx.supabase.rpc("internship_finder_boards", { p_secret: "" });
  if (boardError) return { error: missing(boardError) ? RUN_SQL : boardError.message };
  const known = await knownCompanies(ctx.supabase);
  const { items, report } = await findInternships({ boards: boards || [], known });
  const { data: added, error } = await ctx.supabase.rpc("internship_finder_save", { p_secret: "", p_items: items });
  if (error) return { error: missing(error) ? RUN_SQL : error.message };
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  await ctx.supabase.rpc("internship_finder_log", { p_secret: "", p_found: items.length, p_added: added || 0, p_report: report, p_seconds: seconds });
  refresh();
  return { ok: true, found: items.length, added: added || 0, report, seconds };
}

/** Publishes the ticked drafts. Each is checked on its own; a low-trust one needs its own extra confirmation. */
export async function publishFoundInternships({ ids: list, confirmed, confirmedLow }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  if (confirmed !== true) return { error: "Tick the box to confirm you checked them." };
  const chosen = ids(list);
  if (!chosen.length) return { error: "Tick at least one internship." };
  const { data: rows, error } = await ctx.supabase.from("internships").select("*").in("id", chosen).eq("status", "draft").not("source", "is", null);
  if (error) return { error: missing(error) ? RUN_SQL : error.message };
  const known = await knownCompanies(ctx.supabase);
  const results = [];
  for (const p of rows || []) {
    const t = trustScore(p, { known });
    if (t.level === "low" && confirmedLow !== true) { results.push({ id: p.id, ok: false, error: `Low trust (${t.score}/100): tick the extra box to publish it anyway.` }); continue; }
    const r = await setStatus(ctx.supabase, KINDS.internships, p.id, "published", { confirmed: true });
    results.push({ id: p.id, ok: r.ok === true, error: r.error || null });
  }
  refresh();
  return { ok: true, results, published: results.filter((r) => r.ok).length };
}

/** Removes the ticked drafts and remembers them, so the finder never adds them again. */
export async function discardFoundInternships({ ids: list }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const chosen = ids(list);
  if (!chosen.length) return { error: "Tick at least one internship." };
  const { data: removed, error } = await ctx.supabase.rpc("internship_finder_discard", { p_ids: chosen });
  if (error) return { error: error.message };
  refresh();
  return { ok: true, removed: removed || 0 };
}

const COMPANY_KINDS = ["top", "yc", "startup", "mid"];
const ATS_NAME = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby" };
const ATS_CHECK = {
  greenhouse: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`,
  lever: (s) => `https://api.lever.co/v0/postings/${s}?mode=json&limit=1`,
  ashby: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}`,
};

/** Adds a company's job board (Greenhouse, Lever or Ashby, and the name in its address) to the list the finder reads. */
export async function addFinderCompany({ ats, slug, name, kind }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const s = String(slug || "").trim().toLowerCase();
  const n = String(name || "").trim().slice(0, 120);
  if (!ATS_NAME[ats]) return { error: "Choose Greenhouse, Lever or Ashby." };
  if (!COMPANY_KINDS.includes(kind)) return { error: "Choose what kind of company it is." };
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(s)) return { error: "The board name is the last part of the address, for example groww in job-boards.greenhouse.io/groww." };
  if (n.length < 2) return { error: "Write the company's name." };
  // Check the board answers before adding it, so a typo is caught now and not in tomorrow's search.
  try {
    const res = await fetch(ATS_CHECK[ats](s), { headers: { "user-agent": "CampusCast-InternshipFinder/1.0" }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return { error: `No ${ATS_NAME[ats]} job board is called "${s}" (it answered ${res.status}).` };
  } catch { return { error: "Could not reach the job board. Try again in a minute." }; }
  const { error } = await ctx.supabase.from("internship_finder_companies").insert({ ats, slug: s, name: n, kind, added_by: ctx.user.id });
  if (error) return { error: /duplicate|unique/i.test(error.message) ? "That job board is already on the list." : missing(error) ? RUN_SQL : error.message };
  refresh();
  return { ok: true };
}

/** Changes what kind of company it is (big tech, YC startup, startup, mid-sized). */
export async function setFinderCompanyKind({ id, kind }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  if (!COMPANY_KINDS.includes(kind)) return { error: "Choose what kind of company it is." };
  const { error } = await ctx.supabase.from("internship_finder_companies").update({ kind }).eq("id", Number(id));
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}

export async function removeFinderCompany({ id }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const { error } = await ctx.supabase.from("internship_finder_companies").delete().eq("id", Number(id));
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}
