import Link from "next/link";
import { redirect } from "next/navigation";
import { requireVerified } from "../../../../lib/dash/ctx";
import { circularPoster } from "../../../../lib/circulars/access";
import { kindLabel } from "../../../../lib/circulars/kinds";
import { audienceLabel } from "../../../../lib/dash/meta";
import { fmtDateTime } from "../../../../lib/hackathons/status";
import { aiConfig } from "../../../../lib/exams/config";
import CircularUploader from "../../../../components/dashboard/CircularUploader";

export const metadata = { title: "Post a circular" };

const STATUS = { draft: ["Draft", "#d9c8a8"], published: ["Published", "#7fb48a"], withdrawn: ["Withdrawn", "#e8603c"] };

export default async function ManageCirculars() {
  const { supabase, user, isSuper } = await requireVerified();
  const { departments, canPost, ready } = await circularPoster(supabase, user.id, isSuper);
  if (ready && !canPost) redirect("/dashboard/department");

  // The circulars this person can see as a poster: all of them for the central admin, otherwise their departments'.
  let q = supabase.from("circulars")
    .select("id, title, kind, status, audience_depts, audience_years, published_at, created_at, docs:circular_documents(id, extractions:circular_extractions(id, status, error, created_at))")
    .order("created_at", { ascending: false }).limit(60);
  if (!isSuper && departments.length) q = q.overlaps("audience_depts", departments.map((d) => d.name));
  const { data, error } = ready ? await q : { data: [] };
  const mine = new Set(departments.map((d) => d.name));
  const rows = (data || []).map((c) => ({
    ...c,
    canEdit: isSuper || (c.audience_depts?.length > 0 && c.audience_depts.every((d) => mine.has(d))),
    reading: (c.docs || []).flatMap((d) => d.extractions || []).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null,
  }));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Post a circular</h1>
          <p>Upload the circular as a PDF or a photo. CampusCast reads it and fills in the details. You check it and publish: nobody else has to approve.</p>
        </div>
        <Link className="btn-s" href="/dashboard/department">View as a student</Link>
      </div>

      {!ready ? (
        <p className="form-msg err">The database is not set up for this yet: run <code>supabase/dashboard-14-circulars.sql</code> in the Supabase SQL editor.</p>
      ) : (
        <>
          <p className="inline-msg">Official exam timetables belong under Exam notices, where they get countdowns and exam reminders after the head of department approves them.</p>
          <CircularUploader userId={user.id} departments={departments} isSuper={isSuper} aiReady={aiConfig().providers.length > 0} />
        </>
      )}

      <h2 className="sub-h">{isSuper ? "All circulars" : "Your department's circulars"}</h2>
      {error && <p className="form-msg err">{error.message}</p>}
      {!rows.length ? <div className="empty"><h2>Nothing posted yet</h2><p>Upload a circular above and it will appear here.</p></div> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Circular</th><th>For</th><th>Reading</th><th>Status</th><th /></tr></thead>
            <tbody>{rows.map((c) => {
              const [label, color] = STATUS[c.status] || STATUS.draft;
              const x = c.reading;
              return (
                <tr key={c.id}>
                  <td><b>{c.title}</b><small>{kindLabel(c.kind)} · {c.published_at ? `published ${fmtDateTime(c.published_at)}` : `added ${fmtDateTime(c.created_at)}`}</small></td>
                  <td>{audienceLabel(c)}</td>
                  <td>{!x ? "—" : x.status === "completed" ? <span className="pill soft" style={{ "--c": "#7fb48a" }}>Read</span> : x.status === "failed" ? <span className="pill soft" style={{ "--c": "#e8603c" }} title={x.error || ""}>Failed</span> : <span className="inline-msg">Reading…</span>}</td>
                  <td><span className="pill soft" style={{ "--c": color }}>{label}</span></td>
                  <td className="row-actions">
                    {c.canEdit && <Link className="btn-s" href={`/dashboard/department/manage/${c.id}`}>{c.status === "draft" ? "Review" : "Edit"}</Link>}
                    {c.status !== "draft" && <Link className="btn-s ghost" href={`/dashboard/department/${c.id}`}>View</Link>}
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
