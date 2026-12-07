import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "../../../../lib/supabase/config";
import { findHackathons } from "../../../../lib/hackathons/finder";
import { fillFoundDetails } from "../../../../lib/hackathons/details";
import { aiConfig } from "../../../../lib/exams/config";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Called by pg_cron (supabase/dashboard-32-hackathon-finder.sql) with the shared job secret.
//   { "step": "find" }     once a day: reads the public listings and saves the open ones in India or online as DRAFTS.
//   { "step": "details" }  every 10 minutes: the AI fills in the details of a few drafts from their official listing.
// Nothing is ever published here: an admin reviews every draft first.
export async function POST(req) {
  const secret = process.env.JOB_SECRET;
  if (!secret || !same(req.headers.get("x-job-secret") || "", secret)) return Response.json({ error: "Not allowed." }, { status: 401 });
  if (!supabaseUrl || !supabaseKey) return Response.json({ error: "Database not configured." }, { status: 503 });
  const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { step } = await req.json().catch(() => ({}));

  if (step === "details") {
    const providers = aiConfig().providers;
    if (!providers.length) return Response.json({ filled: 0, error: "No AI key is set on the server." });
    try {
      const results = await fillFoundDetails({ db, secret, providers });
      return Response.json({ filled: results.filter((r) => r.ok).length, results: results.map(({ id, ok, error }) => ({ id, ok, error })) });
    } catch (e) {
      return Response.json({ error: String(e?.message || e).slice(0, 200) }, { status: 500 });
    }
  }

  const started = Date.now();
  const { items, report } = await findHackathons();
  const { data: added, error } = await db.rpc("hackathon_finder_save", { p_secret: secret, p_items: items });
  await db.rpc("hackathon_finder_log", { p_secret: secret, p_found: items.length, p_added: error ? 0 : added || 0,
    p_report: error ? { ...report, save: `error: ${error.message.slice(0, 120)}` } : report, p_seconds: Math.round((Date.now() - started) / 100) / 10 });
  return Response.json({ found: items.length, added: error ? 0 : added, error: error?.message || null, sources: report });
}
