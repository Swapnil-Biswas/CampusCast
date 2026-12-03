import { createClient, getUser } from "../../../../lib/supabase/server";
import { aiConfig } from "../../../../lib/exams/config";
import { sniffFile } from "../../../../lib/exams/pdf";
import { ExtractionError } from "../../../../lib/exams/provider";
import { readLink, LinkError, MAX_BYTES } from "../../../../lib/opportunities/linkread";

// Posters and photos can be large; Gemini reads files up to about 14 MB. Web pages keep the 3 MB limit in linkread.js.
const MAX_FILE_BYTES = 10_000_000;
import { readToDrafts } from "../../../../lib/opportunities/read";

export const dynamic = "force-dynamic";
export const maxDuration = 300;   // a long poster or PDF can take a minute or more

const json = (body, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Reads a poster, PDF or photo (multipart field "file"), or a web link (JSON { url }), and saves the opportunities it finds
// as drafts for the signed-in person. Only research and internships the person may post are saved.
export async function POST(req) {
  const supabase = await createClient();
  const user = await getUser();
  if (!supabase || !user) return json({ error: "Please sign in." }, 401);

  const [{ data: canResearch }, { data: canInternships }] = await Promise.all([
    supabase.rpc("can_post_research"), supabase.rpc("can_post_internships"),
  ]);
  if (canResearch !== true && canInternships !== true) return json({ error: "Only faculty, admins and club organisers can read opportunities." }, 403);
  const allowed = { research: canResearch === true, internship: canInternships === true };

  const { providers } = aiConfig();
  if (!providers.length) return json({ error: "AI reading isn't set up on this server yet. You can still type the details in by hand." }, 503);

  let source;
  try {
    const type = req.headers.get("content-type") || "";
    if (type.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") return json({ error: "Choose a file to read." }, 400);
      if (file.size > MAX_FILE_BYTES) return json({ error: "That file is too large (over 10 MB). Compress the photo or PDF and try again." }, 400);
      const bytes = Buffer.from(await file.arrayBuffer());
      const sniff = sniffFile(bytes);
      if (!sniff.ok) return json({ error: sniff.message }, 400);
      source = { bytes, mime: sniff.mime, filename: String(file.name || "upload").slice(0, 120), sourceUrl: null };
    } else {
      const body = await req.json().catch(() => null);
      if (!body || typeof body.url !== "string") return json({ error: "Give a link to read." }, 400);
      const page = await readLink(body.url.trim());
      source = { bytes: page.bytes, mime: page.mime, filename: page.finalUrl, sourceUrl: body.url.trim() };
    }
  } catch (e) {
    if (e instanceof LinkError) return json({ error: e.message }, 400);
    return json({ error: "Could not read that. Please try again." }, 400);
  }

  try {
    const out = await readToDrafts({
      supabase, userId: user.id, allowed, providers, sleep, fetchImpl: fetch,
      bytes: source.bytes, mime: source.mime, filename: source.filename, sourceUrl: source.sourceUrl,
    });
    if (!out.created.length && !out.skipped.length) return json({ error: "No research or internship was found in that document." }, 422);
    return json(out);
  } catch (e) {
    if (e instanceof ExtractionError) return json({ error: e.message, code: e.code }, 422);
    console.error("[opportunity read]", e?.message || e);   // never includes keys or file contents
    return json({ error: "Something went wrong while reading. Please try again." }, 500);
  }
}
