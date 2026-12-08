"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

// The editor for a research post or an internship. The form comes from the spec in lib/; nothing is published
// until the person ticks the confirmation and presses Publish. Publishing first saves what is on the screen.
const str = (v) => (v === null || v === undefined ? "" : String(v));

function Field({ f, value, onChange, disabled }) {
  const id = `f-${f.k}`;
  const common = { id, name: f.k, value, onChange, disabled, "aria-describedby": f.help ? `${id}-h` : undefined };
  let control;
  if (f.t === "textarea") control = <textarea {...common} maxLength={f.max} />;
  else if (f.t === "select") control = (
    <select {...common}>
      <option value="">Choose…</option>
      {f.options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
    </select>
  );
  else if (f.t === "date") control = <input type="date" {...common} />;
  else if (f.t === "number") control = <input type="number" inputMode="decimal" step="any" min={f.min ?? 0} max={f.max} {...common} />;
  else if (f.t === "url") control = <input type="url" {...common} maxLength={f.max} placeholder="https://" />;
  else control = <input type="text" {...common} maxLength={f.max} placeholder={f.ph} />;
  return (
    <div className="field">
      <label htmlFor={id}>{f.label}{f.req ? " *" : ""}</label>
      {control}
      {f.help && <small id={`${id}-h`}>{f.help}</small>}
    </div>
  );
}

export default function OpportunityEditor({ spec, post, noun, backHref, saveAction, statusAction, removeAction }) {
  const router = useRouter();
  const [values, setValues] = useState(() => Object.fromEntries(spec.map((f) => [f.k, str(post[f.k])])));
  const [errors, setErrors] = useState([]);
  const [done, setDone] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, start] = useTransition();
  const published = post.status === "published";

  const show = (r, message) => {
    if (r?.error) { setErrors(r.errors?.length ? r.errors : [r.error]); setDone(""); return false; }
    setErrors([]); setDone(message); router.refresh(); return true;
  };
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const save = (e) => {
    e?.preventDefault();
    start(async () => { show(await saveAction({ id: post.id, data: values }), published ? "Changes saved. The post stays live." : "Draft saved. Students cannot see it yet."); });
  };
  const publish = () => start(async () => {
    const saved = await saveAction({ id: post.id, data: values });
    if (!show(saved, "")) return;
    const r = await statusAction({ id: post.id, status: "published", confirmed: true });
    if (show(r, "Published. Verified students can now see it.")) setConfirmed(false);
  });
  const takeBack = () => start(async () => {
    show(await statusAction({ id: post.id, status: "draft" }), "Taken back to a draft. Students cannot see it now.");
  });
  const remove = () => {
    if (!window.confirm(published ? `Delete this ${noun} permanently? Students will stop seeing it straight away. This cannot be undone.` : `Delete this ${noun} draft? This cannot be undone.`)) return;
    start(async () => {
      const r = await removeAction(post.id);
      if (r?.error) show(r, ""); else router.push(backHref);
    });
  };

  return (
    <>
      {post.read_by_ai && (
        <div className="form-msg opp-ai-note" role="note">
          <b>Filled in by AI from a document.</b> Check every field against the original before you publish.
          {post.source_path && <> <a className="link-btn" href={`/api/opportunities/file/${post.id}`} target="_blank" rel="noopener noreferrer">View the source</a></>}
          {post.source_url && <> · <a className="link-btn" href={post.source_url} target="_blank" rel="noopener noreferrer">Source link</a></>}
        </div>
      )}
      <form className="form opp-form" onSubmit={save}>
        {spec.map((f) => <Field key={f.k} f={f} value={values[f.k]} onChange={set(f.k)} disabled={pending} />)}
        {errors.length > 0 && (
          <div className="form-msg err" role="alert">
            <ul>{errors.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        )}
        {done && <p className="form-msg" role="status">{done}</p>}
        <div className="notice-actions">
          <button className="btn" type="submit" disabled={pending}>{published ? "Save changes" : "Save draft"}</button>
          <Link className="btn-s ghost" href={backHref}>Back to my posts</Link>
        </div>
      </form>

      <section className="opp-panel" aria-label="Publish">
        {published ? (
          <>
            <h2>Live</h2>
            <p>Verified students can see this {noun}. Taking it back to a draft hides it again.</p>
            <div className="notice-actions">
              <button className="btn-s" type="button" disabled={pending} onClick={takeBack}>Take back to draft</button>
              <button className="btn-s ghost" type="button" disabled={pending} onClick={remove}>Delete permanently</button>
            </div>
          </>
        ) : (
          <>
            <h2>Publish</h2>
            <p>Students see a {noun} only after you publish it. Nobody else has to approve it, so check every field first. Nothing here was written by AI or filled in for you.</p>
            <label className="opp-check">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={pending} />
              <span>I have checked these details. Show this {noun} to every verified student.</span>
            </label>
            <div className="notice-actions">
              <button className="btn" type="button" disabled={pending || !confirmed} onClick={publish}>Publish</button>
              <button className="btn-s ghost" type="button" disabled={pending} onClick={remove}>Delete draft</button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
