import { randomUUID } from "node:crypto";
import { extractWithFallback } from "../exams/chain.js";
import { OPPORTUNITY_TASK } from "./task.js";
import { normalizeOpportunities } from "./normalize.js";
import { KINDS } from "./kinds.js";
import { ExtractionError } from "../exams/provider.js";

// What to tell the person when the private copy of the poster cannot be saved.
export function storageProblem(message = "") {
  if (/bucket/i.test(message)) return "The poster storage is not set up yet. In Supabase, run supabase/dashboard-17-opportunity-reading.sql, then try again.";
  if (/row-level|policy|permission|denied/i.test(message)) return "You are not allowed to keep this file yet. Check that your account is verified and allowed to post, then try again.";
  return `Could not keep the file: ${String(message).slice(0, 160)}`;
}

export const BUCKET = "opportunity-files";
// The reader says "research" or "internship"; the registry in kinds.js is keyed by "research" and "internships".
export const REGISTRY = { research: "research", internship: "internships" };

const EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Reads one document (a PDF, photo, or the text of a page) and saves what it finds as DRAFTS. Nothing is published here.
// Only kinds the person may post are saved; the others are reported back. The poster itself is kept privately.
export async function readToDrafts({ supabase, userId, allowed, bytes, mime, filename, sourceUrl = null, providers, fetchImpl, sleep }) {
  const ai = await extractWithFallback({
    providers, pdf: bytes, mime, task: OPPORTUNITY_TASK, filename, departments: [], fetchImpl, sleep,
  });
  const { items, skipped } = normalizeOpportunities(ai.input);
  const out = { created: [], skipped: [...skipped], provider: ai.provider };

  const usable = items.filter((it) => {
    if (allowed[it.kind]) return true;
    out.skipped.push({ title: it.values.title, reason: KINDS[REGISTRY[it.kind]].denied });
    return false;
  });
  if (!usable.length) return out;

  // Keep a private copy of a PDF or photo, so the reader and students can see the poster it came from.
  let sourcePath = null;
  const ext = EXT[mime];
  if (ext) {
    sourcePath = `${userId}/${randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(sourcePath, bytes, { contentType: mime, upsert: false });
    if (error) throw new ExtractionError("storage", storageProblem(error.message), true);
  }
  const sourceMime = ext ? mime : mime === "text/plain" ? "text/plain" : null;

  for (const it of usable) {
    const row = {
      ...it.values, author_id: userId, status: "draft", read_by_ai: true,
      source_path: sourcePath, source_mime: sourceMime, source_url: sourceUrl,
    };
    const table = KINDS[REGISTRY[it.kind]].table;
    const { data, error } = await supabase.from(table).insert(row).select("id").single();
    if (error) out.skipped.push({ title: it.values.title, reason: String(error.message).slice(0, 160) });
    else out.created.push({ id: data.id, kind: it.kind, title: it.values.title });
  }
  return out;
}
