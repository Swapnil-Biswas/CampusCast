import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, Pencil } from "lucide-react";
import { requireVerified } from "../../../../lib/dash/ctx";
import { circularPoster } from "../../../../lib/circulars/access";
import { isUuid } from "../../../../lib/hackathons/validate";
import { fmtDateTime } from "../../../../lib/hackathons/status";
import { kindLabel } from "../../../../lib/circulars/kinds";
import { URGENCY, audienceLabel } from "../../../../lib/dash/meta";
import Countdown from "../../../../components/dashboard/Countdown";
import { Remind } from "../../../../components/dashboard/Bits";

export const metadata = { title: "Circular" };

const day = (d) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function CircularDetail({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, user, isSuper } = await requireVerified();
  // The database only returns circulars this person may see.
  const [{ data: c }, { data: docs }, { departments }] = await Promise.all([
    supabase.from("circulars").select("*").eq("id", id).maybeSingle(),
    supabase.from("circular_documents").select("id, original_filename, mime_type, created_at").eq("circular_id", id).order("created_at"),
    circularPoster(supabase, user.id, isSuper),
  ]);
  if (!c) notFound();
  const mine = new Set(departments.map((d) => d.name));
  const canEdit = isSuper || (c.audience_depts?.length > 0 && c.audience_depts.every((d) => mine.has(d)));

  const urg = URGENCY[c.urgency];
  const doc = docs?.[0] || null;
  const nowMs = Date.now();
  const when = c.deadline_at || c.event_at;
  const upcoming = c.status === "published" && when && new Date(when).getTime() > nowMs;
  const dates = c.details?.important_dates || [];
  const instructions = c.details?.instructions || [];

  return (
    <div className="hk-page">
      <Link href="/dashboard/department" className="back-link"><ArrowLeft size={16} /> Department</Link>
      {c.status === "draft" && <p className="form-msg">This is a draft. Students cannot see it. {canEdit && <Link href={`/dashboard/department/manage/${c.id}`}>Open the editor to publish</Link>}</p>}
      {c.status === "withdrawn" && <p className="form-msg err" role="status">This circular was withdrawn. Students no longer see it.</p>}

      <div className="notice-top">
        <span className="pill" style={{ background: urg.color, color: urg.text }}>{urg.label}</span>
        <span className="pill soft" style={{ "--c": "#f3b63f" }}>{kindLabel(c.kind)}</span>
      </div>
      <div className="page-head">
        <div>
          <h1>{c.title}</h1>
          <p>For {audienceLabel(c)}{c.sections ? ` · Sections ${c.sections}` : ""}</p>
        </div>
        {canEdit && <Link className="btn-s" href={`/dashboard/department/manage/${c.id}`}><Pencil size={14} /> Edit</Link>}
      </div>

      {upcoming && <Countdown target={new Date(when).getTime()} label={c.deadline_at ? "Time left" : "Starts in"} detail={fmtDateTime(when)} />}

      {c.summary && <p style={{ whiteSpace: "pre-line" }}>{c.summary}</p>}

      <div className="notice-actions">
        {upcoming && c.announcement_id && <Remind kind="announcement" refId={c.announcement_id} title={c.title} url={`/dashboard/department/${c.id}`} at={when} />}
        {c.link && <a className="btn-s clay" href={c.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Open the link</a>}
        {doc && <a className="btn-s" href={`/api/circulars/file/${doc.id}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Open the circular</a>}
        {doc && <a className="btn-s" href={`/api/circulars/file/${doc.id}?download=1`}><Download size={16} /> Download</a>}
      </div>

      {instructions.length > 0 && (<><h2 className="sub-h">What you need to do</h2><ul>{instructions.map((x, i) => <li key={i}>{x}</li>)}</ul></>)}
      {(dates.length > 0 || c.deadline_at || c.event_at) && (
        <>
          <h2 className="sub-h">Dates</h2>
          <ul>
            {c.deadline_at && <li><b>Last date:</b> {fmtDateTime(c.deadline_at)}</li>}
            {c.event_at && <li><b>When:</b> {fmtDateTime(c.event_at)}</li>}
            {dates.map((x, i) => <li key={i}><b>{x.label}:</b> {x.time ? fmtDateTime(`${x.date}T${x.time}:00+05:30`) : day(x.date)}</li>)}
          </ul>
        </>
      )}

      <p className="inline-msg">
        {[c.ref_number && `Ref: ${c.ref_number}`, c.issued_on && `Dated ${day(c.issued_on)}`, c.issued_by && `Issued by ${c.issued_by}`, c.published_at && `Posted ${fmtDateTime(c.published_at)}`].filter(Boolean).join(" · ")}
      </p>

      {doc && (
        <div className="rv-pdf">
          {doc.mime_type?.startsWith("image/")
            ? <img className="rv-img" src={`/api/circulars/file/${doc.id}`} alt={`The circular: ${c.title}`} />
            : <iframe title="The circular" src={`/api/circulars/file/${doc.id}`} />}
        </div>
      )}
    </div>
  );
}
