"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ExternalLink, LoaderCircle, Megaphone, Plus, Save, Trash2, Undo2, XCircle } from "lucide-react";
import { reapplyCircularReading, removeCircular, saveCircular, setCircularStatus } from "../../app/dashboard/department/manage/actions";
import { publishIssues, validateCircular } from "../../lib/circulars/validate";
import { KINDS, MAX_DATES, MAX_SUMMARY } from "../../lib/circulars/kinds";
import { toLocalInput } from "../../lib/hackathons/validate";
import { URGENCY } from "../../lib/dash/meta";
import { DepartmentPicker, Reach, YearPicker } from "./CircularAudience";

const STATUS = { draft: ["Draft: students cannot see it", "#d9c8a8"], published: ["Published: students can see it", "#7fb48a"], withdrawn: ["Withdrawn: students no longer see it", "#e8603c"] };
// the editor's field -> the name the AI reading used for it, so "Check" badges show on the right fields
const META = {
  title: "title", summary: "summary", kind: "kind", refNumber: "refNumber", issuedOn: "issuedOn", issuedBy: "issuedBy",
  years: "years", sections: "sections", urgency: "urgency", deadline: "deadline", eventAt: "eventDate",
  importantDates: "importantDates", instructions: "instructions", link: "link",
};
// Fields a circular may well not have: an empty one needs no "Check" badge.
const OPTIONAL = new Set(["refNumber", "issuedOn", "years", "sections", "deadline", "eventAt", "importantDates", "instructions", "link"]);

export default function CircularEditor({ c, meta, warnings, autofilled, file, departments, isSuper, isAdmin, reading, qrLinks = [], applyError = "" }) {
  const router = useRouter();
  const top = useRef(null);
  const [f, setF] = useState(() => ({
    title: c.title === "Untitled circular" ? "" : c.title || "", summary: c.summary || "", kind: c.kind || "general",
    refNumber: c.ref_number || "", issuedOn: c.issued_on || "", issuedBy: c.issued_by || "",
    allDepts: c.audience_depts === null, depts: c.audience_depts || [], years: c.audience_years || [], sections: c.sections || "",
    urgency: c.urgency ?? 2, deadline: toLocalInput(c.deadline_at), eventAt: toLocalInput(c.event_at), link: c.link || "",
    importantDates: (c.details?.important_dates || []).map((x) => ({ label: x.label || "", date: x.date || "", time: x.time || "" })),
    instructions: (c.details?.instructions || []).join("\n"),
  }));
  const [touched, setTouched] = useState({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  const change = (patch) => { setF((s) => ({ ...s, ...patch })); setTouched((t) => ({ ...t, ...Object.fromEntries(Object.keys(patch).map((k) => [k, true])) })); setDirty(true); setMsg(null); };
  const set = (key, value) => change({ [key]: value });
  const setDate = (n, key, value) => set("importantDates", f.importantDates.map((x, i) => (i === n ? { ...x, [key]: value } : x)));
  const flagged = (key) => {
    const m = autofilled && !touched[key] && META[key] ? meta?.[META[key]] : null;
    return Boolean(m?.needsReview) && !(OPTIONAL.has(key) && m.source === "missing");
  };

  // Plain functions (not components), so inputs keep their focus while typing.
  const badge = (key) => flagged(key)
    ? <span className="chk" title={[meta[META[key]].source !== "explicit" ? `Not stated directly on the circular (${meta[META[key]].source})` : "Please confirm", meta[META[key]].evidence ? `“${meta[META[key]].evidence}”` : ""].filter(Boolean).join(" · ")}><AlertTriangle size={12} /> Check</span>
    : null;
  const input = (key, label, props = {}) => (
    <div className="field"><label htmlFor={`ci-${key}`}>{label} {badge(key)}</label><input id={`ci-${key}`} type="text" value={f[key]} onChange={(e) => set(key, e.target.value)} {...props} /></div>
  );
  const area = (key, label, rows, max) => (
    <div className="field"><label htmlFor={`ci-${key}`}>{label} {badge(key)}</label><textarea id={`ci-${key}`} rows={rows} maxLength={max} value={f[key]} onChange={(e) => set(key, e.target.value)} /></div>
  );

  const rules = { allowed: departments.map((d) => d.name), isSuper, isAdmin, wasUrgency: c.urgency };
  const check = useMemo(() => validateCircular(f, rules), [f]);   // eslint-disable-line react-hooks/exhaustive-deps
  const issues = check.ok ? publishIssues({ ...check.patch, details: check.details }) : null;

  const finish = (res, okText) => {
    setBusy(null);
    if (res?.error) { setMsg({ err: true, text: res.errors?.length > 1 ? res.errors.join(" ") : res.error }); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); return false; }
    setDirty(false); setMsg({ text: okText }); router.refresh(); return true;
  };
  const save = async () => { setBusy("save"); setMsg(null); return finish(await saveCircular({ id: c.id, data: f }), c.status === "published" ? "Changes saved. Students see them now." : "Saved."); };
  const setStatus = async (status, text, confirmText) => {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(status); setMsg(null);
    const saved = dirty || status === "published" ? await saveCircular({ id: c.id, data: f }) : { ok: true };
    if (saved.error) return finish(saved);
    finish(await setCircularStatus({ id: c.id, status }), text);
  };
  const refill = async () => {
    if ((dirty || autofilled) && !confirm("This replaces what is in the form with what the AI read from the circular. Continue?")) return;
    setBusy("refill"); setMsg(null);
    const res = await reapplyCircularReading(c.id);
    if (res?.error) { setBusy(null); setMsg({ err: true, text: res.error }); return; }
    window.location.reload();
  };
  const remove = async () => {
    if (!confirm(`Remove "${c.title}" and its file? This cannot be undone.`)) return;
    setBusy("remove");
    const r = await removeCircular(c.id);
    if (r.error) return finish(r);
    router.push("/dashboard/department/manage");
  };

  const [statusLabel, statusColor] = STATUS[c.status] || STATUS.draft;
  const dis = Boolean(busy);
  const published = c.status === "published";

  return (
    <div className="rv" ref={top}>
      <div className="page-head">
        <div><h1>{f.title || "New circular"}</h1><p><span className="pill soft" style={{ "--c": statusColor }}>{statusLabel}</span></p></div>
      </div>

      {msg && <p className={`form-msg${msg.err ? " err" : ""}`} role={msg.err ? "alert" : "status"}>{msg.text}</p>}
      {autofilled && (
        <div className="form-msg">
          The AI filled in what it could read from the circular. <b>Please check every value against it</b>; anything marked <span className="chk"><AlertTriangle size={12} /> Check</span> was unclear or not stated.
          {warnings?.length > 0 && <ul className="warn">{warnings.map((x, i) => <li key={i}><AlertTriangle size={14} /> {x.message}</li>)}</ul>}
        </div>
      )}
      {reading?.status === "completed" && c.status === "draft" && (
        <div className={`form-msg${!autofilled || applyError ? " err" : ""}`}>
          {applyError ? <>The AI read the circular, but some details could not be saved into this form. {applyError}</>
            : !autofilled ? <>The AI has read the circular, but the form was not filled in.</> : <>Form looks wrong or empty? You can fill it again from the AI reading.</>}
          {" "}<button type="button" className="btn-s" disabled={dis} onClick={refill}>{busy === "refill" ? "Filling…" : "Fill the form from the AI reading"}</button>
        </div>
      )}
      {reading?.status === "failed" && <div className="form-msg err">The AI could not read the circular: {reading.error} You can fill the details in by hand below.</div>}
      {reading && ["queued", "processing"].includes(reading.status) && <div className="form-msg">The circular is still being read. Come back in a minute and reload.</div>}

      <div className="rv-grid">
        <aside className="rv-pdf">
          <div className="rv-pdf-head">
            <b>{file?.filename || "Circular"}</b>
            {file?.url && <a className="btn-s" href={file.url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Open</a>}
          </div>
          {file?.url ? (file.mime?.startsWith("image/") ? <img className="rv-img" src={file.url} alt="The circular" /> : <iframe title="Circular" src={file.url} />)
            : <div className="empty"><p>{file ? "The file could not be loaded." : "No file uploaded. You can fill the form in by hand."}</p></div>}
        </aside>

        <form className="rv-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <fieldset className="rv-fs" disabled={dis}>
            <section className="rv-card">
              <h2>The circular</h2>
              {input("title", "Subject", { maxLength: 140 })}
              {area("summary", "What students need to know", 6, MAX_SUMMARY)}
              <div className="rv-two">
                <div className="field"><label htmlFor="ci-kind">Kind {badge("kind")}</label>
                  <select id="ci-kind" value={f.kind} onChange={(e) => set("kind", e.target.value)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                {input("refNumber", "Circular / reference number", { maxLength: 120 })}
                {input("issuedBy", "Issued by", { maxLength: 160, placeholder: "e.g. Head of Department, CSE" })}
                {input("issuedOn", "Date on the circular", { type: "date" })}
              </div>
            </section>

            <section className="rv-card">
              <h2>Who it is for</h2>
              <DepartmentPicker departments={departments} isSuper={isSuper} depts={f.depts} allDepts={f.allDepts} onChange={change} />
              <YearPicker years={f.years} onChange={(v) => set("years", v)} badge={badge("years")} />
              {input("sections", "Sections (shown to students, does not limit who sees it)", { maxLength: 80, placeholder: "e.g. A and B" })}
              <Reach depts={f.depts} allDepts={f.allDepts} years={f.years} />
              <div className="field"><label htmlFor="ci-urgency">How urgent? {badge("urgency")}</label>
                <select id="ci-urgency" value={f.urgency} onChange={(e) => set("urgency", Number(e.target.value))}>
                  {URGENCY.filter((u) => u.id > 0 || isAdmin || c.urgency === 0).map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
                </select>
                <small className="inline-msg">{URGENCY[f.urgency]?.hint}</small></div>
            </section>

            <section className="rv-card">
              <h2>Dates and instructions</h2>
              <div className="rv-two">
                {input("deadline", "Last date to act (shown with a countdown)", { type: "datetime-local" })}
                {input("eventAt", "When it happens", { type: "datetime-local" })}
              </div>
              <p className="inline-msg">All times are India time. Students can set reminders before the last date, or before the event if there is no last date.</p>
              <h3>Other important dates {badge("importantDates")}</h3>
              {f.importantDates.map((x, n) => (
                <div key={n} className="rv-two">
                  <div className="field"><label htmlFor={`ci-d${n}-label`}>What is it?</label><input id={`ci-d${n}-label`} type="text" maxLength={120} value={x.label} onChange={(e) => setDate(n, "label", e.target.value)} /></div>
                  <div className="field"><label htmlFor={`ci-d${n}-date`}>Date and time (time optional)</label>
                    <span className="chips-line"><input id={`ci-d${n}-date`} type="date" value={x.date} onChange={(e) => setDate(n, "date", e.target.value)} />
                      <input type="time" aria-label={`Time of date ${n + 1}`} value={x.time} onChange={(e) => setDate(n, "time", e.target.value)} />
                      <button type="button" className="btn-s ghost" aria-label={`Remove date ${n + 1}`} onClick={() => set("importantDates", f.importantDates.filter((_, i) => i !== n))}><Trash2 size={14} /></button></span></div>
                </div>
              ))}
              {f.importantDates.length < MAX_DATES && <div><button type="button" className="btn-s" onClick={() => set("importantDates", [...f.importantDates, { label: "", date: "", time: "" }])}><Plus size={14} /> Add a date</button></div>}
              {area("instructions", "Instructions to students (one per line)", 4)}
              {input("link", "Link (if any)", { placeholder: "https://..." })}
              {qrLinks.length > 0 && <p className="form-msg" role="status">The circular has a QR code. Open each link to check it is the right page: {qrLinks.map((u, i) => <span key={u}>{i ? ", " : ""}<a href={u} target="_blank" rel="noopener noreferrer">{u}</a></span>)}</p>}
            </section>
          </fieldset>

          <section className="rv-card" aria-label="Before you publish">
            <h2>Before you publish</h2>
            {!check.ok ? <ul className="warn">{check.errors.map((e, i) => <li key={i}><XCircle size={14} /> {e}</li>)}</ul> : (
              <>
                {issues.blocking.length > 0 && <ul className="warn">{issues.blocking.map((e, i) => <li key={i}><XCircle size={14} /> {e}</li>)}</ul>}
                {issues.hints.length > 0
                  ? <><p className="inline-msg">Worth a second look. You can still publish:</p><ul className="warn">{issues.hints.map((e, i) => <li key={i}><AlertTriangle size={14} /> {e}</li>)}</ul></>
                  : issues.blocking.length === 0 && <p className="inline-msg">Ready to publish.</p>}
              </>
            )}
            <p className="inline-msg">Everyone it is for can open the whole uploaded file.</p>
          </section>

          <div className="rv-bar">
            <span className="inline-msg">{dirty ? "You have unsaved changes." : "All changes saved."}</span>
            <button type="button" className="btn-s" disabled={dis || !dirty || !check.ok} onClick={save}>{busy === "save" ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />} {published ? "Save changes" : "Save"}</button>
            {!published && <button type="button" className="btn" disabled={dis || !check.ok || issues?.blocking.length > 0} onClick={() => setStatus("published", "Published. Students can see it now.", "Publish this circular now? The students it is for are told straight away.")}>{busy === "published" ? <LoaderCircle size={16} className="spin" /> : <Megaphone size={16} />} {c.status === "withdrawn" ? "Publish again" : "Publish now"}</button>}
            {published && <button type="button" className="btn-s" disabled={dis} onClick={() => setStatus("withdrawn", "Withdrawn. Students no longer see it.", "Withdraw this circular? Students will not see it, and their reminders for it are removed.")}><Undo2 size={14} /> Withdraw</button>}
            {!published && <button type="button" className="btn-s ghost" disabled={dis} onClick={remove}><Trash2 size={14} /> Delete</button>}
          </div>
        </form>
      </div>
    </div>
  );
}
