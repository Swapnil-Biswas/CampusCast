"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

// Reads a poster, PDF, photo or web link with AI and saves what it finds as DRAFTS. Nothing is published here: each
// draft is checked and published on its own page, by the person who posted it.
const MANAGE = { research: "/dashboard/research/manage", internship: "/dashboard/internships/manage" };

export default function OpportunityReader() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const send = (init) => start(async () => {
    setError(""); setResult(null);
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

  return (
    <section className="opp-panel" aria-label="Read a poster, PDF or link">
      <h2>Read a poster, PDF or link</h2>
      <p>AI reads the document and fills in a draft for each research programme or internship it finds, using only what is written. One poster can give several drafts. You check every draft before you publish it.</p>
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
        <div className="form-msg" role="status">
          <b>{result.created.length} draft{result.created.length === 1 ? "" : "s"} created.</b> Open each one, check it, then publish it.
          {result.created.length > 0 && (
            <ul>{result.created.map((c) => <li key={c.id}><Link href={`${MANAGE[c.kind]}/${c.id}`}>{c.title}</Link> <span className="audience">{c.kind === "research" ? "Research" : "Internship"}</span></li>)}</ul>
          )}
          {result.skipped.length > 0 && (
            <><b>Not saved:</b><ul>{result.skipped.map((s, i) => <li key={i}>{s.title}: {s.reason}</li>)}</ul></>
          )}
        </div>
      )}
    </section>
  );
}
