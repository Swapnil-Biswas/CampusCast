"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, ImageIcon, Link2, LoaderCircle, Sparkles, UploadCloud, X } from "lucide-react";
import { publishResearchMany } from "../../app/dashboard/research/actions";
import { publishInternshipMany } from "../../app/dashboard/internships/actions";

// Reads a poster, PDF, photo or web link with AI and saves what it finds as DRAFTS. The person then ticks the drafts
// they have checked and publishes them together. Each draft is still checked on its own; the ones that are not complete
// are reported back and stay as drafts.
const MANAGE = { research: "/dashboard/research/manage", internship: "/dashboard/internships/manage" };
const ACCEPT = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function OpportunityReader() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [file, setFile] = useState(null);
  const [drag, setDrag] = useState(false);
  const [mode, setMode] = useState("");
  const [pending, start] = useTransition();

  const send = (init) => start(async () => {
    setError(""); setResult(null); setOutcome(null); setPicked(new Set()); setConfirmed(false);
    let res, data;
    try {
      res = await fetch("/api/opportunities/read", { method: "POST", ...init });
      data = await res.json().catch(() => ({}));
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      return;
    }
    if (!res.ok) setError(data.error || "Could not read it. Please try again.");
    else { setResult(data); setUrl(""); setFile(null); router.refresh(); }
  });

  const choose = (f) => {
    setError("");
    if (!f) return;
    if (!ACCEPT.includes(f.type)) { setError("Choose a PDF, or a JPG, PNG or WebP photo."); return; }
    if (f.size > 10 * 1048576) { setError("That file is over 10 MB."); return; }
    setFile(f);
  };
  const onFile = (e) => {
    e.preventDefault();
    if (!file) { setError("Choose a file first."); return; }
    const body = new FormData();
    body.append("file", file);
    setMode("file");
    send({ body });
  };
  const onLink = (e) => {
    e.preventDefault();
    setMode("link");
    send({ headers: { "content-type": "application/json" }, body: JSON.stringify({ url: url.trim() }) });
  };

  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allIds = result?.created.map((c) => c.id) || [];

  const publish = () => start(async () => {
    const chosen = result.created.filter((c) => picked.has(c.id));
    const research = chosen.filter((c) => c.kind === "research").map((c) => c.id);
    const internships = chosen.filter((c) => c.kind === "internship").map((c) => c.id);
    const found = [];
    if (research.length) found.push(await publishResearchMany({ ids: research, confirmed: true }));
    if (internships.length) found.push(await publishInternshipMany({ ids: internships, confirmed: true }));
    const results = found.flatMap((f) => f?.results || []);
    const failed = found.find((f) => f?.error);
    setOutcome({ results, error: failed?.error || null });
    setPicked(new Set());
    setConfirmed(false);
    router.refresh();
  });

  const status = (id) => outcome?.results?.find((r) => r.id === id);

  return (
    <section className="opp-panel oppr" aria-label="Read a poster, PDF or link">
      <div className="oppr-head">
        <span className="oppr-badge" aria-hidden="true"><Sparkles size={20} /></span>
        <div>
          <h2>Read a poster, PDF or link</h2>
          <p>AI fills in a draft for each programme it finds, using only what is written. Check the drafts, then publish.</p>
        </div>
      </div>

      <div className="oppr-grid">
        <form className="oppr-card" onSubmit={onFile}>
          <span className="oppr-step">1 · Upload a file</span>
          <label
            className={`oppr-drop${drag ? " over" : ""}${file ? " has" : ""}`}
            onDragOver={(e) => { e.preventDefault(); if (!pending) setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); if (!pending) choose(e.dataTransfer.files?.[0]); }}
          >
            <input type="file" accept={ACCEPT.join(",")} disabled={pending} aria-label="Poster, PDF or photo"
              onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
            {file ? (
              <span className="oppr-file">
                {file.type === "application/pdf" ? <FileText size={22} aria-hidden="true" /> : <ImageIcon size={22} aria-hidden="true" />}
                <span className="oppr-name"><b>{file.name}</b><small>{size(file.size)} · click to change</small></span>
              </span>
            ) : (
              <span className="oppr-empty">
                <UploadCloud size={26} aria-hidden="true" />
                <span><b>Click to choose</b> or drop a file here</span>
                <small>PDF, JPG, PNG or WebP · up to 10 MB</small>
              </span>
            )}
          </label>
          <div className="oppr-actions">
            {file && <button type="button" className="btn-s ghost" disabled={pending} onClick={() => setFile(null)}><X size={14} /> Remove</button>}
            <button className="btn-s clay" type="submit" disabled={pending || !file}>
              {pending && mode === "file" ? <><LoaderCircle size={14} className="spin" /> Reading…</> : "Read the file"}
            </button>
          </div>
        </form>

        <form className="oppr-card" onSubmit={onLink}>
          <span className="oppr-step">2 · Or paste a link</span>
          <div className="oppr-search">
            <Link2 size={18} aria-hidden="true" />
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://programme-page or a PDF link" disabled={pending} aria-label="Web link" />
            {url && !pending && <button type="button" className="oppr-clear" aria-label="Clear link" onClick={() => setUrl("")}><X size={14} /></button>}
          </div>
          <small className="oppr-hint">Web pages up to 3 MB. A page that loads its text only with scripts cannot be read; save it as a PDF or screenshot instead.</small>
          <div className="oppr-actions">
            <button className="btn-s clay" type="submit" disabled={pending || !url.trim()}>
              {pending && mode === "link" ? <><LoaderCircle size={14} className="spin" /> Reading…</> : "Read the link"}
            </button>
          </div>
        </form>
      </div>
      {error && <p className="form-msg err" role="alert">{error}</p>}

      {result && (
        <div className="form-msg opp-checklist" role="status">
          <b>{result.created.length} draft{result.created.length === 1 ? "" : "s"} created.</b> Open a draft to check it, or tick the ones you are happy with and publish them together.
          {result.created.length > 0 && (
            <>
              <div className="opp-read-row">
                <button className="btn-s" type="button" disabled={pending} onClick={() => setPicked(new Set(allIds))}>Select all</button>
                <button className="btn-s ghost" type="button" disabled={pending} onClick={() => setPicked(new Set())}>Clear</button>
              </div>
              <ul className="opp-tick-list">
                {result.created.map((c) => {
                  const s = status(c.id);
                  return (
                    <li key={c.id}>
                      <label className="opp-check">
                        <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} disabled={pending || (s && s.ok)} />
                        <span>
                          <Link href={`${MANAGE[c.kind]}/${c.id}`}>{c.title}</Link>{" "}
                          <span className="audience">{c.kind === "research" ? "Research" : "Internship"}</span>
                          {s?.ok && <span className="pill soft" style={{ "--c": "#7fb48a" }}>Published</span>}
                          {s && !s.ok && <span className="inline-msg"> · Not published: {s.error}</span>}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              <label className="opp-check">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={pending} />
                <span>I have checked the selected drafts against the original. Show them to every verified student.</span>
              </label>
              <div className="opp-read-row">
                <button className="btn" type="button" disabled={pending || !confirmed || picked.size === 0} onClick={publish}>
                  Publish selected ({picked.size})
                </button>
              </div>
            </>
          )}
          {outcome?.error && <p className="inline-msg">{outcome.error}</p>}
          {result.skipped.length > 0 && (
            <><b>Not saved:</b><ul>{result.skipped.map((s, i) => <li key={i}>{s.title}: {s.reason}</li>)}</ul></>
          )}
        </div>
      )}
    </section>
  );
}
