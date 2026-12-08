"use server";
import { revalidatePath } from "next/cache";
import { requireVerified } from "../../../../lib/dash/ctx";
import { findResearch, readPage } from "../../../../lib/research/finder";
import { researchTrust, SHOW_AT } from "../../../../lib/research/trust";
import { knownOrganisers } from "../../../../lib/research/known";
import { KINDS } from "../../../../lib/opportunities/kinds";
import { isUuid, setStatus } from "../../../../lib/opportunities/manage";

// The research finder's drafts. Only a central admin reviews them.
async function admin() {
  const ctx = await requireVerified();
  return ctx.isAdmin ? ctx : null;
}
const refresh = () => { revalidatePath("/dashboard/research"); revalidatePath("/dashboard/research/manage"); };
const ids = (list) => [...new Set((Array.isArray(list) ? list : []).filter(isUuid))].slice(0, 200);
const missing = (e) => /function .*does not exist|schema cache|column .* does not exist|relation .* does not exist/i.test(e?.message || "");
const RUN_SQL = "Run supabase/dashboard-35-research-finder.sql in Supabase first.";

/** Runs the finder now (the same as the daily job) and saves what scores 60 or above as drafts. */
export async function findResearchNow() {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const started = Date.now();
  const { data: src, error: srcError } = await ctx.supabase.rpc("research_finder_sources", { p_secret: "" });
  if (srcError) return { error: missing(srcError) ? RUN_SQL : srcError.message };
  const known = await knownOrganisers(ctx.supabase);
  const { items, report } = await findResearch({ pages: src?.pages || [], boards: src?.boards || [], known });
  const { data: added, error } = await ctx.supabase.rpc("research_finder_save", { p_secret: "", p_items: items });
  if (error) return { error: missing(error) ? RUN_SQL : error.message };
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  await ctx.supabase.rpc("research_finder_log", { p_secret: "", p_found: items.length, p_added: added || 0, p_report: report, p_seconds: seconds });
  refresh();
  return { ok: true, found: items.length, added: added || 0, report, seconds };
}

/** Publishes the ticked drafts the admin approved. Each one's score is worked out again: under 60 is never published. */
export async function publishFoundResearch({ ids: list, confirmed }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  if (confirmed !== true) return { error: "Tick the box to confirm you checked them." };
  const chosen = ids(list);
  if (!chosen.length) return { error: "Tick at least one opportunity." };
  const { data: rows, error } = await ctx.supabase.from("research_posts").select("*").in("id", chosen).eq("status", "draft").not("source", "is", null);
  if (error) return { error: missing(error) ? RUN_SQL : error.message };
  const known = await knownOrganisers(ctx.supabase);
  const results = [];
  for (const p of rows || []) {
    const t = researchTrust(p, { known });
    if (t.score < SHOW_AT) { results.push({ id: p.id, ok: false, error: `Its score is now ${t.score}/100, under ${SHOW_AT}.` }); continue; }
    await ctx.supabase.from("research_posts").update({ trust_score: t.score, trust: { checks: t.checks, flags: t.flags } }).eq("id", p.id);
    const r = await setStatus(ctx.supabase, KINDS.research, p.id, "published", { confirmed: true });
    results.push({ id: p.id, ok: r.ok === true, error: r.error || null });
  }
  refresh();
  return { ok: true, results, published: results.filter((r) => r.ok).length };
}

/** Removes the ticked drafts and remembers them, so the finder never adds them again. */
export async function discardFoundResearch({ ids: list }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const chosen = ids(list);
  if (!chosen.length) return { error: "Tick at least one opportunity." };
  const { data: removed, error } = await ctx.supabase.rpc("research_finder_discard", { p_ids: chosen });
  if (error) return { error: error.message };
  refresh();
  return { ok: true, removed: removed || 0 };
}

const PAGE_KINDS = ["institute", "academy", "company"];

/** Adds an official programme page to the list. It is read once now, so a page the site does not allow is caught at once. */
export async function addResearchPage({ name, organiser, url, alsoUrl, keyword, kind }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const n = String(name || "").trim().slice(0, 120), o = String(organiser || "").trim().slice(0, 160);
  const u = String(url || "").trim(), k = String(keyword || "").trim().slice(0, 80) || null, also = String(alsoUrl || "").trim() || null;
  if (n.length < 3) return { error: "Write the programme's name." };
  if (o.length < 2) return { error: "Write who runs it (the institute or company)." };
  if (!/^https:\/\/[^\s]+$/i.test(u) || u.length > 500) return { error: "The page address must start with https://" };
  if (also && (!/^https:\/\/[^\s]+$/i.test(also) || also.length > 500)) return { error: "The second page's address must start with https://, or be left empty." };
  if (!PAGE_KINDS.includes(kind)) return { error: "Choose institute, science academy or company." };
  if (k && k.length < 3) return { error: "The keyword must be at least 3 letters, or left empty." };
  const r = await readPage(fetch, { id: 0, name: n, organiser: o, url: u, also_url: also, keyword: k, kind }, Date.now(), new Map());
  if (/robots\.txt|bot check|Could not reach|Not a valid/.test(r.status)) return { error: `Not added: ${r.status}.` };
  const { error } = await ctx.supabase.from("research_finder_pages").insert({ name: n, organiser: o, url: u, also_url: also, keyword: k, kind, added_by: ctx.user.id });
  if (error) return { error: /duplicate|unique/i.test(error.message) ? "That page is already on the list." : missing(error) ? RUN_SQL : error.message };
  refresh();
  return { ok: true, status: r.status };
}

export async function removeResearchPage({ id }) {
  const ctx = await admin();
  if (!ctx) return { error: "Only an admin can do this." };
  const { error } = await ctx.supabase.from("research_finder_pages").delete().eq("id", Number(id));
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}
