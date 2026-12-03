"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { publishResearchMany } from "../../app/dashboard/research/actions";
import { publishInternshipMany } from "../../app/dashboard/internships/actions";

// Reads a poster, PDF, photo or web link with AI and saves what it finds as DRAFTS. The person then ticks the drafts
// they have checked and publishes them together. Each draft is still checked on its own; the ones that are not complete
// are reported back and stay as drafts.
const MANAGE = { research: "/dashboard/research/manage", internship: "/dashboard/internships/manage" };

export default function OpportunityReader() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [outcome, setOutcome] = useState(null);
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
    else { setResult(data); setUrl(""); router.refresh(); }
  });

  const onFile = (e) => {
    e.preventDefault();
    const file = e.currentTarget.elements.file.files[0];
    if (!file) { setError("Choose a file first."); return; }
    const body = new FormData();
    body.append("file", file);
    send({ body });
  };
  const onLink = (e) => {
    e.preventDefault();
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
    <section className="opp-panel" aria-label="Read a poster, PDF or link">
      <h2>Read a poster, PDF or link</h2>
      <p>AI reads the document and fills in a draft for each research programme or internship it finds, using only what is written. One poster can give several drafts. Tick the ones you have checked, then publish them together.</p>
      <form className="opp-read-row" onSubmit={onFile}>
        <input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={pending} aria-label="Poster, PDF or photo" />
        <button className="btn-s" type="submit" disabled={pending}>{pending ? "Reading…" : "Read the file"}</button>
      </form>
      <form className="opp-read-row" onSubmit={onLink}>
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… a programme page, or a link to a PDF" disabled={pending} aria-label="Web link" />
        <button className="btn-s" type="submit" disabled={pending || !url.trim()}>{pending ? "Reading…" : "Read the link"}</button>
      </form>
      <p className="inline-msg">Files up to 10 MB; web pages up to 3 MB. Posters, photos, PDFs and web pages with readable text work. A page that only loads its text with scripts cannot be read; save it as a PDF or screenshot instead.</p>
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
