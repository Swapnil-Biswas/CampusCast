import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "../../../../lib/supabase/config";
import { findResearch } from "../../../../lib/research/finder";
import { knownFromSources } from "../../../../lib/research/known";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Called once a day by pg_cron (supabase/dashboard-35-research-finder.sql) with the shared job secret.
// Reads the official programme pages and the companies' job boards, gives each find a trust score, and saves the ones
// scoring 60 or above as DRAFTS. Nothing is ever published here: an admin reviews every draft first.
export async function POST(req) {
  const secret = process.env.JOB_SECRET;
  if (!secret || !same(req.headers.get("x-job-secret") || "", secret)) return Response.json({ error: "Not allowed." }, { status: 401 });
  if (!supabaseUrl || !supabaseKey) return Response.json({ error: "Database not configured." }, { status: 503 });
  const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const started = Date.now();
  const { data: src, error: srcError } = await db.rpc("research_finder_sources", { p_secret: secret });
  if (srcError) return Response.json({ error: srcError.message }, { status: 500 });
  const { items, report } = await findResearch({ pages: src?.pages || [], boards: src?.boards || [], known: knownFromSources(src) });
  const { data: added, error } = await db.rpc("research_finder_save", { p_secret: secret, p_items: items });
  await db.rpc("research_finder_log", { p_secret: secret, p_found: items.length, p_added: error ? 0 : added || 0,
    p_report: error ? { ...report, save: `error: ${error.message.slice(0, 120)}` } : report, p_seconds: Math.round((Date.now() - started) / 100) / 10 });
  return Response.json({ found: items.length, added: error ? 0 : added, error: error?.message || null, sources: report });
}
