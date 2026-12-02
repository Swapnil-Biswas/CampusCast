import { shortBranch } from "../dash/meta.js";
import { MAX_DETAILS_BYTES, bytesOf } from "./kinds.js";

// Decides what to write into a DRAFT circular after the AI has read the file, and writes it. It fills the draft once;
// after that the teacher's edits are never overwritten. It never touches status or the departments the teacher chose,
// and nothing here publishes anything.

/**
 * @param circular  { id, audience_depts, details }  the current draft row
 * @param norm      the result of normalizeCircular() (.result, .warnings)
 * @returns { skip: true } | { patch, warnings }
 */
export function planCircularApply(circular, norm, { extractionId, now = new Date(), force = false } = {}) {
  if (!force && circular.details?.extraction?.autofilled) return { skip: true };
  const r = norm.result;
  const warnings = [...norm.warnings];
  const patch = {};
  const put = (k, v) => { if (v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)) patch[k] = v; };

  put("title", r.title);
  put("summary", r.summary);
  put("kind", r.kind);
  put("ref_number", r.refNumber);
  put("issued_on", r.issuedOn);
  put("issued_by", r.issuedBy);
  put("audience_years", r.years);
  put("sections", r.sections);
  put("urgency", r.urgency);
  put("deadline_at", r.deadline);
  put("event_at", r.eventAt);
  put("link", r.link);

  // The teacher chose who it is for when uploading. Say so if the circular names other departments.
  const chosen = circular.audience_depts;
  const others = chosen ? r.departments.filter((d) => !chosen.includes(d)) : [];
  if (others.length) warnings.push({ field: "departments", code: "other_departments", message: `The circular also names ${others.map(shortBranch).join(", ")}, which you did not choose. Check who it is for.` });

  const details = {
    ...(circular.details || {}),
    important_dates: [...r.importantDates], instructions: [...r.instructions],
    extraction: { autofilled: true, extractionId, requiresReview: true, warnings, qrLinks: r.qrLinks || [], listsStudents: r.listsStudents, appliedAt: now.toISOString() },
  };
  let cut = false;
  while ((details.instructions.length || details.important_dates.length) && bytesOf(details) > MAX_DETAILS_BYTES) {
    (details.instructions.length ? details.instructions : details.important_dates).pop(); cut = true;
  }
  if (cut) warnings.push({ field: "instructions", code: "details_too_long", message: "Not every instruction and date fitted. Please check them against the circular." });
  patch.details = details;
  return { patch, warnings };
}

/** One update with everything; if the database refuses, one field at a time so everything that can be saved is saved. */
export async function applyCircularPatch(supabase, id, patch) {
  const update = (obj) => supabase.from("circulars").update(obj).eq("id", id);
  if (!(await update(patch)).error) return { ok: true, saved: Object.keys(patch), failed: [] };
  const saved = [], failed = [];
  const keys = [...Object.keys(patch).filter((k) => k !== "details"), ...(patch.details ? ["details"] : [])];
  for (const key of keys) {
    const { error } = await update({ [key]: patch[key] });
    if (error) failed.push({ key, message: String(error.message || error).slice(0, 160) }); else saved.push(key);
  }
  return { ok: failed.length === 0, saved, failed };
}

export function describeApplyFailure(failed) {
  if (!failed?.length) return "";
  const missing = failed.filter((f) => /column|schema cache/i.test(f.message));
  if (missing.length) return `The database is missing some columns (${missing.map((f) => f.key).join(", ")}). Run supabase/dashboard-14-circulars.sql in the Supabase SQL editor, then press "Fill the form from the AI reading".`;
  return `These fields could not be filled in: ${failed.map((f) => f.key).join(", ")}. ${failed[0].message}`;
}
