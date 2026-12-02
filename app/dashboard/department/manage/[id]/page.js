import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireVerified } from "../../../../../lib/dash/ctx";
import { circularPoster } from "../../../../../lib/circulars/access";
import { isUuid } from "../../../../../lib/hackathons/validate";
import CircularEditor from "../../../../../components/dashboard/CircularEditor";

export const metadata = { title: "Edit circular" };

export default async function EditCircular({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, user, isAdmin, isSuper } = await requireVerified();
  const { departments, canPost } = await circularPoster(supabase, user.id, isSuper);
  if (!canPost) redirect("/dashboard/department");

  const [{ data: c }, { data: docs }] = await Promise.all([
    supabase.from("circulars").select("*").eq("id", id).maybeSingle(),
    supabase.from("circular_documents").select("id, original_filename, storage_path, mime_type, created_at, extractions:circular_extractions(id, status, error, field_meta, created_at)").eq("circular_id", id).order("created_at"),
  ]);
  if (!c) notFound();
  const mine = new Set(departments.map((d) => d.name));
  if (!isSuper && !(c.audience_depts?.length && c.audience_depts.every((d) => mine.has(d)))) redirect("/dashboard/department/manage");   // another department's

  const doc = docs?.[0] || null;
  let url = null;
  if (doc) {
    const { data: signed } = await supabase.storage.from("circular-files").createSignedUrl(doc.storage_path, 3600);
    url = signed?.signedUrl || null;
  }
  const latest = doc ? [...(doc.extractions || [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null : null;
  const ex = c.details?.extraction;

  return (
    <>
      <Link href="/dashboard/department/manage" className="back-link"><ArrowLeft size={16} /> All circulars</Link>
      <CircularEditor
        key={ex?.appliedAt || "manual"}
        c={c}
        meta={latest?.field_meta || {}}
        applyError={latest?.field_meta?._applyError || ""}
        warnings={ex?.warnings || []}
        autofilled={Boolean(ex?.autofilled)}
        qrLinks={ex?.qrLinks || []}
        file={doc && { url, filename: doc.original_filename, mime: doc.mime_type }}
        departments={departments}
        isSuper={isSuper}
        isAdmin={isAdmin}
        reading={latest && { status: latest.status, error: latest.error }}
      />
    </>
  );
}
