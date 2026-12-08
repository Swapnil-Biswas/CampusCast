import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "../../../../lib/supabase/config";
import { findInternships } from "../../../../lib/internships/finder";
import { companyKey } from "../../../../lib/internships/trust";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Called once a day by pg_cron (supabase/dashboard-34-internship-finder.sql) with the shared job secret.
// Reads Unstop's public internship feed and the job boards on the admins' company list, gives each internship a trust
// score, and saves the new ones as DRAFTS. Nothing is ever published here: an admin reviews every draft first.
export async function POST(req) {
  const secret = process.env.JOB_SECRET;
  if (!secret || !same(req.headers.get("x-job-secret") || "", secret)) return Response.json({ error: "Not allowed." }, { status: 401 });
  if (!supabaseUrl || !supabaseKey) return Response.json({ error: "Database not configured." }, { status: 503 });
  const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const started = Date.now();
  const { data: boards, error: boardError } = await db.rpc("internship_finder_boards", { p_secret: secret });
  if (boardError) return Response.json({ error: boardError.message }, { status: 500 });
  // The companies on the list are known; the admin page adds the ones already published here when it shows the score.
  const known = new Set((boards || []).map((b) => companyKey(b.name)));
  const { items, report } = await findInternships({ boards: boards || [], known });
  const { data: added, error } = await db.rpc("internship_finder_save", { p_secret: secret, p_items: items });
  await db.rpc("internship_finder_log", { p_secret: secret, p_found: items.length, p_added: error ? 0 : added || 0,
    p_report: error ? { ...report, save: `error: ${error.message.slice(0, 120)}` } : report, p_seconds: Math.round((Date.now() - started) / 100) / 10 });
  return Response.json({ found: items.length, added: error ? 0 : added, error: error?.message || null, sources: report });
}
