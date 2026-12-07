import { createClient, getUser } from "../../../../lib/supabase/server";
import { aiConfig } from "../../../../lib/exams/config";
import { sniffFile } from "../../../../lib/exams/pdf";
import { ExtractionError } from "../../../../lib/exams/provider";
import { extractWithFallback } from "../../../../lib/exams/chain";
import { NOTICE_TASK } from "../../../../lib/notices/task";
import { normalizeNotice } from "../../../../lib/notices/normalize";

export const dynamic = "force-dynamic";
export const maxDuration = 300;   // a long scan can take a minute or more

const MAX_FILE_BYTES = 20_000_000;
const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Reads a notice (PDF or photo, multipart field "file") and returns values to fill the "Publish a notice" form.
// Nothing is saved or published here: the person checks the form and confirms before publishing.
export async function POST(req) {
  const supabase = await createClient();
  const user = await getUser();
  if (!supabase || !user) return json({ error: "Please sign in." }, 401);

  // Only people who may publish notices: verified admins, or verified leads of a club.
  const [{ data: me }, { data: led }] = await Promise.all([
    supabase.from("profiles").select("role, status").eq("id", user.id).maybeSingle(),
    supabase.from("club_admins").select("club_id").eq("user_id", user.id).limit(1),
  ]);
  const isAdmin = ["admin", "super_admin"].includes(me?.role);
  if (me?.status !== "verified" || (!isAdmin && !(led || []).length)) return json({ error: "Only admins and club leads can read notices." }, 403);

  const { providers } = aiConfig();
  if (!providers.length) return json({ error: "AI reading isn't set up on this server yet. You can still type the notice in by hand." }, 503);

  let bytes, mime, filename;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") return json({ error: "Choose a file to read." }, 400);
    if (file.size > MAX_FILE_BYTES) return json({ error: "That file is too large (over 20 MB). Compress it and try again." }, 400);
    bytes = Buffer.from(await file.arrayBuffer());
    const sniff = sniffFile(bytes);
    if (!sniff.ok) return json({ error: sniff.message }, 400);
    mime = sniff.mime;
    filename = String(file.name || "notice").slice(0, 120);
  } catch {
    return json({ error: "Could not read that file. Please try again." }, 400);
  }

  try {
    const ai = await extractWithFallback({ providers, pdf: bytes, mime, task: NOTICE_TASK, filename, departments: [], fetchImpl: fetch, sleep });
    const values = normalizeNotice(ai.input || {});
    if (!values.title && !values.body) return json({ error: "No notice text could be read from that file. Try a clearer photo or the PDF." }, 422);
    return json({ values, provider: ai.provider });
  } catch (e) {
    if (e instanceof ExtractionError) return json({ error: e.message, code: e.code }, 422);
    console.error("[notice read]", e?.message || e);   // never includes keys or file contents
    return json({ error: "Something went wrong while reading. Please try again." }, 500);
  }
}
