"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download, Plus, Search, Trash2 } from "lucide-react";
import { deleteClubForm, saveClubForm, setEntryStatus, submitClubForm, withdrawClubForm } from "../../app/dashboard/clubs/actions";
import { QUESTION_TYPES, STATUS, STATUS_CHOICES, statusLabel } from "../../lib/clubs/meta";
import { shortBranch } from "../../lib/dash/meta";
import "../../app/dashboard/clubs.css";

const toLocal = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// ---------- the leads' editor ----------
export function FormEditor({ form, kind, clubId, events = [], backHref }) {
  const router = useRouter();
  const [v, setV] = useState({
    title: form?.title || "", intro: form?.intro || "", status: form?.status || "open", closes_at: toLocal(form?.closes_at),
    capacity: form?.capacity ?? "", event_id: form?.event_id || events[0]?.id || "",
  });
  const [qs, setQs] = useState(() => (form?.questions || (kind === "recruitment"
    ? [{ label: "Why do you want to join?", type: "long", required: true }, { label: "What skills or experience do you have?", type: "long" }]
    : [])).map((q, i) => ({ key: i, ...q, options: Array.isArray(q.options) ? q.options.join("\n") : q.options || "" })));
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const setQ = (i, patch) => setQs(qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i, d) => { const next = [...qs]; [next[i], next[i + d]] = [next[i + d], next[i]]; setQs(next); };

  const save = (e) => {
    e.preventDefault();
    start(async () => {
      const input = { ...v, closes_at: v.closes_at ? new Date(v.closes_at).toISOString() : "", club_id: clubId, event_id: kind === "event" && !form ? v.event_id : undefined,
        questions: qs.map(({ key, ...q }) => q) };
      if (kind === "event" && !form && !v.event_id) return setMsg({ err: true, text: "Pick the event." });
      const r = await saveClubForm(form?.id || null, input);
      if (r?.error) return setMsg({ err: true, text: r.error });
      router.push(`/dashboard/clubs/forms/${r.id}`);
      router.refresh();
    });
  };
  const destroy = () => {
    if (!confirm("Delete this form and every answer in it? This cannot be undone.")) return;
    start(async () => { const r = await deleteClubForm(form.id); if (r?.error) setMsg({ err: true, text: r.error }); else { router.push(backHref); router.refresh(); } });
  };

  return (
    <form className="club-editor-form" onSubmit={save}>
      <section className="hk-sec">
        <h2>{kind === "event" ? "Event registration" : "Recruitment"}</h2>
        {kind === "event" && !form && (
          <div className="field"><label htmlFor="fe-event">Event</label>
            <select id="fe-event" value={v.event_id} onChange={(e) => setV({ ...v, event_id: e.target.value, title: v.title || `Register for ${events.find((x) => x.id === e.target.value)?.title || ""}` })}>
              {events.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
          </div>
        )}
        <div className="field"><label htmlFor="fe-title">Title</label>
          <input id="fe-title" type="text" required maxLength={140} value={v.title} onChange={set("title")} placeholder={kind === "event" ? "Register for Utsav 2026" : "Core team 2027: apply now"} />
        </div>
        <div className="field"><label htmlFor="fe-intro">What students should know</label>
          <textarea id="fe-intro" maxLength={3000} value={v.intro} onChange={set("intro")} style={{ minHeight: 100 }} placeholder={kind === "event" ? "Teams of up to 4. Bring your college ID." : "We are looking for designers, developers and writers. Shortlisted students get a short interview."} />
        </div>
        <div className="club-two">
          <div className="field"><label htmlFor="fe-status">Status</label>
            <select id="fe-status" value={v.status} onChange={set("status")}>
              <option value="open">Open: students can sign up</option>
              <option value="draft">Draft: only leads can see it</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div className="field"><label htmlFor="fe-closes">Closes (optional)</label><input id="fe-closes" type="datetime-local" value={v.closes_at} onChange={set("closes_at")} /></div>
          {kind === "event" && <div className="field"><label htmlFor="fe-cap">Places (optional)</label><input id="fe-cap" type="text" inputMode="numeric" value={v.capacity} onChange={set("capacity")} placeholder="No limit" /><small>When full, new sign-ups join a waiting list.</small></div>}
        </div>
        <p className="inline-msg">Every sign-up includes the student&apos;s name, USN, branch, year and college email. You do not need to ask for these.</p>
      </section>

      <section className="hk-sec">
        <h2>Questions <small>{qs.length ? `${qs.length} of 25` : "none: students just press Sign up"}</small></h2>
        {qs.map((q, i) => (
          <div key={q.key} className="club-q">
            <div className="club-q-row">
              <input type="text" aria-label={`Question ${i + 1}`} value={q.label} maxLength={200} onChange={(e) => setQ(i, { label: e.target.value })} placeholder="Your question" />
              <select aria-label="Answer type" value={q.type || "short"} onChange={(e) => setQ(i, { type: e.target.value })}>{QUESTION_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
            </div>
            {q.type === "choice" && <textarea aria-label="Choices" value={q.options} onChange={(e) => setQ(i, { options: e.target.value })} placeholder={"One choice per line\nDesign\nDevelopment"} style={{ minHeight: 70 }} />}
            <div className="club-q-row tools">
              <label className="inline-msg"><input type="checkbox" checked={Boolean(q.required)} onChange={(e) => setQ(i, { required: e.target.checked })} /> Must answer</label>
              <span style={{ flex: 1 }} />
              <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
              <button type="button" className="icon-btn" aria-label="Move down" disabled={i === qs.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
              <button type="button" className="icon-btn" aria-label="Remove question" onClick={() => setQs(qs.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
        {qs.length < 25 && <p><button type="button" className="btn-s" onClick={() => setQs([...qs, { key: Date.now(), label: "", type: "short", required: false, options: "" }])}><Plus size={16} /> Add a question</button></p>}
        {form && <p className="inline-msg">Changing a question does not change answers already sent.</p>}
      </section>

      <div className="notice-actions club-save">
        <button className="btn" disabled={pending}>{pending ? "Saving..." : form ? "Save the form" : "Create the form"}</button>
        <Link className="btn-s ghost" href={backHref}>Cancel</Link>
        {form && <button type="button" className="btn-s ghost" disabled={pending} onClick={destroy}><Trash2 size={14} /> Delete form</button>}
        {msg && <p className={"form-msg" + (msg.err ? " err" : "")} role={msg.err ? "alert" : "status"} style={{ margin: 0 }}>{msg.text}</p>}
      </div>
    </form>
  );
}

// ---------- the student's form ----------
export function FormFill({ form, mine, open }) {
  const router = useRouter();
  const [a, setA] = useState(mine?.answers || {});
  const [editing, setEditing] = useState(!mine);
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const send = (e) => {
    e.preventDefault();
    start(async () => {
      const r = await submitClubForm(form.id, a);
      if (r?.error) return setMsg({ err: true, text: r.error });
      setMsg({ text: r.status === "waitlist" ? "It is full, so you are on the waiting list. You will be told if a place opens." : mine ? "Your answers were updated." : form.kind === "event" ? "You are registered." : "Your application was sent. The club will tell you what happens next." });
      setEditing(false); router.refresh();
    });
  };
  const leave = () => {
    if (!confirm(form.kind === "event" ? "Cancel your registration?" : "Take back your application? Your answers will be deleted.")) return;
    start(async () => { const r = await withdrawClubForm(form.id); if (r?.error) setMsg({ err: true, text: r.error }); else { setA({}); setEditing(true); setMsg({ text: "Done. You can sign up again while the form is open." }); router.refresh(); } });
  };

  if (mine && !editing) {
    return (
      <section className="hk-sec">
        <h2>Your {form.kind === "event" ? "registration" : "application"}</h2>
        <p><span className="pill soft" style={{ "--c": STATUS[mine.status]?.color }}>{statusLabel(mine.status, form.kind)}</span> <span className="inline-msg">Sent {new Date(mine.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></p>
        {form.questions.length > 0 && <dl className="club-answers">{form.questions.map((q) => <div key={q.id}><dt>{q.label}</dt><dd>{a[q.id] || <span className="inline-msg">No answer</span>}</dd></div>)}</dl>}
        {msg && <p className={"form-msg" + (msg.err ? " err" : "")} role="status">{msg.text}</p>}
        {open && (
          <div className="notice-actions" style={{ marginTop: 0 }}>
            {form.questions.length > 0 && ["applied", "registered", "waitlist"].includes(mine.status) && <button type="button" className="btn-s" onClick={() => setEditing(true)}>Change my answers</button>}
            {["applied", "registered", "waitlist"].includes(mine.status) && <button type="button" className="btn-s ghost" disabled={pending} onClick={leave}>{form.kind === "event" ? "Cancel registration" : "Take back my application"}</button>}
          </div>
        )}
      </section>
    );
  }
  if (!open) return <section className="hk-sec"><h2>This form is closed</h2><p className="inline-msg">It is not taking sign-ups right now.</p></section>;

  return (
    <form className="hk-sec" onSubmit={send}>
      <h2>{form.kind === "event" ? "Register" : "Apply"}</h2>
      {form.questions.map((q) => {
        const id = `ff-${q.id}`, val = a[q.id] || "", on = (x) => setA({ ...a, [q.id]: x });
        return (
          <div key={q.id} className="field">
            <label htmlFor={id}>{q.label}{q.required && <span aria-hidden="true"> *</span>}</label>
            {q.type === "long" ? <textarea id={id} required={q.required} maxLength={2000} value={val} onChange={(e) => on(e.target.value)} style={{ minHeight: 110 }} />
              : q.type === "choice" ? <select id={id} required={q.required} value={val} onChange={(e) => on(e.target.value)}><option value="">Pick one</option>{q.options.map((o) => <option key={o}>{o}</option>)}</select>
              : q.type === "yesno" ? <select id={id} required={q.required} value={val} onChange={(e) => on(e.target.value)}><option value="">Pick one</option><option>Yes</option><option>No</option></select>
              : <input id={id} type="text" required={q.required} maxLength={300} value={val} onChange={(e) => on(e.target.value)} />}
          </div>
        );
      })}
      <p className="inline-msg">The club&apos;s leads will see your name, USN, branch, year and college email with your answers.</p>
      {msg && <p className={"form-msg" + (msg.err ? " err" : "")} role={msg.err ? "alert" : "status"}>{msg.text}</p>}
      <div className="notice-actions" style={{ marginTop: 0 }}>
        <button className="btn" disabled={pending}>{pending ? "Sending..." : mine ? "Save my answers" : form.kind === "event" ? "Register" : "Send my application"}</button>
        {mine && <button type="button" className="btn-s ghost" onClick={() => setEditing(false)}>Cancel</button>}
      </div>
    </form>
  );
}

// ---------- the leads' list of sign-ups ----------
export function EntriesTable({ form, entries }) {
  const [rows, setRows] = useState(entries);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState("all");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const choices = STATUS_CHOICES[form.kind];
  const words = q.trim().toLowerCase();
  const shown = useMemo(() => rows.filter((r) => (only === "all" || r.status === only)
    && (!words || `${r.full_name} ${r.usn} ${r.email} ${r.branch}`.toLowerCase().includes(words))), [rows, only, words]);
  const change = (r, status) => start(async () => {
    const res = await setEntryStatus(r.id, status, form.kind);
    if (res?.error) return setMsg(res.error);
    setMsg(""); setRows(rows.map((x) => (x.id === r.id ? { ...x, status } : x)));
  });

  return (
    <>
      <div className="club-bar">
        <label className="club-search"><Search size={16} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, USN or email" aria-label="Search sign-ups" />
        </label>
        <a className="btn-s" href={`/dashboard/clubs/forms/${form.id}/csv`}><Download size={16} /> Download spreadsheet</a>
      </div>
      <div className="filters" role="group" aria-label="Show">
        <button type="button" className={"chip" + (only === "all" ? " on" : "")} onClick={() => setOnly("all")}>All <small>{rows.length}</small></button>
        {choices.map((s) => <button type="button" key={s} className={"chip" + (only === s ? " on" : "")} onClick={() => setOnly(s)}>{statusLabel(s, form.kind)} <small>{rows.filter((r) => r.status === s).length}</small></button>)}
      </div>
      {msg && <p className="form-msg err" role="alert">{msg}</p>}
      {!shown.length ? <div className="empty"><h2>{rows.length ? "Nobody matches" : "No sign-ups yet"}</h2><p>{rows.length ? "Try another word or filter." : "Share the form's page with students, or post an update about it."}</p></div> : (
        <div className="club-entries">
          {shown.map((r) => (
            <details key={r.id} className="club-entry">
              <summary>
                <b>{r.full_name || "A student"}</b>
                <small>{[r.usn, r.branch && shortBranch(r.branch), r.year && `Year ${r.year}`].filter(Boolean).join(" · ")}</small>
                <span className="pill soft" style={{ "--c": STATUS[r.status]?.color }}>{statusLabel(r.status, form.kind)}</span>
              </summary>
              <div className="club-entry-body">
                <p className="inline-msg"><a href={`mailto:${r.email}`}>{r.email}</a> · sent {new Date(r.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
                {form.questions.length > 0 && <dl className="club-answers">{form.questions.map((q) => <div key={q.id}><dt>{q.label}</dt><dd>{r.answers?.[q.id] || <span className="inline-msg">No answer</span>}</dd></div>)}</dl>}
                <div className="notice-actions" style={{ marginTop: 0 }}>
                  <span className="inline-msg">Mark as</span>
                  {choices.filter((s) => s !== r.status).map((s) => <button type="button" key={s} className="btn-s" disabled={pending} onClick={() => change(r, s)}>{statusLabel(s, form.kind)}</button>)}
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
      <p className="inline-msg">Marking someone as {form.kind === "event" ? "registered or not accepted" : "shortlisted, selected or not selected"} sends them a notice.</p>
    </>
  );
}
