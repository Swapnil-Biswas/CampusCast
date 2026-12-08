"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleHelp, ExternalLink, FileSearch, Globe, LoaderCircle, Plus, Search, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { addResearchPage, discardFoundResearch, findResearchNow, publishFoundResearch, removeResearchPage } from "../../app/dashboard/research/manage/finder-actions";

const SOURCE = { page: "Official programme page", greenhouse: "Company board (Greenhouse)", lever: "Company board (Lever)", ashby: "Company board (Ashby)" };
const SHORT = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby" };
const PAGE_KIND = { institute: "Institute", academy: "Science academy", company: "Company research lab" };
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—");
const day = (d) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : null);
const summary = (r) => [`${r?.pages ?? 0} programme page${r?.pages === 1 ? "" : "s"} open`, ...Object.entries(r || {}).filter(([k]) => SHORT[k]).map(([k, v]) => `${SHORT[k]} ${typeof v === "number" ? v : "✗"}`)].join(" · ");

// What the research finder found, scoring 60 or above, for an admin to check and publish. Students see none of it until then.
export default function FoundResearch({ found, hidden = 0, runs = [], pages = [] }) {
  const router = useRouter();
  const [picked, setPicked] = useState(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState("");
  const [pg, setPg] = useState({ name: "", organiser: "", url: "", alsoUrl: "", keyword: "", kind: "institute" });
  const [pending, start] = useTransition();
  const doing = pending || !!busy;

  useEffect(() => {                                      // a visible clock while a search runs
    if (!busy) return undefined;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return found.filter((h) => !n || [h.title, h.organiser, h.field].some((x) => String(x || "").toLowerCase().includes(n)));
  }, [found, q]);
  const toggle = (id) => setPicked((s) => { const x = new Set(s); x.has(id) ? x.delete(id) : x.add(id); return x; });
  const run = (kind, fn) => start(async () => {
    setBusy(kind); setMsg(null);
    const r = await fn();
    setBusy("");
    if (r?.error) setMsg({ err: true, text: r.error });
    else if (kind === "find") setMsg({ text: `Search finished in ${r.seconds}s. ${summary(r.report)}. ${r.found} scored 60 or above, ${r.added} new added for review.${r.report?.below_cutoff ? ` ${r.report.below_cutoff} scored under 60 and were left out.` : ""}` });
    else if (kind === "publish") {
      const bad = r.results.filter((x) => !x.ok);
      setMsg({ err: bad.length > 0, text: `${r.published} published.${bad.length ? ` Not published: ${bad.map((b) => `${found.find((x) => x.id === b.id)?.title} (${b.error})`).join("; ")}` : ""}` });
    } else if (kind === "discard") setMsg({ text: `${r.removed} deleted. They will not be added again.` });
    else if (kind === "page") { setMsg({ text: `Page added. Right now it shows: ${r.status}.` }); setPg({ name: "", organiser: "", url: "", alsoUrl: "", keyword: "", kind: pg.kind }); }
    else if (kind === "unpage") setMsg({ text: "Page removed from the list." });
    if (!r?.error && (kind === "publish" || kind === "discard")) { setPicked(new Set()); setConfirmed(false); }
    router.refresh();
  });

  const last = runs[0];
  const statusOf = Object.fromEntries((last?.report?.page_status || []).map((s) => [s.id, s.status]));

  return (
    <section className="opp-panel oppr found-hk found-int" aria-label="Research opportunities found online">
      <div className="oppr-head">
        <span className="oppr-badge" aria-hidden="true"><FileSearch size={20} /></span>
        <div>
          <h2>Found online ({found.length} waiting for review)</h2>
          <p>Every morning at 6:30 CampusCast reads the <b>official programme pages</b> below (IIT, IISc and science academy summer research programmes, and company research labs) and the companies&apos; own job boards for <b>research internships</b> that BMSIT students can apply for. Each find gets a trust score out of 100, with the reasons. <b>Only finds scoring 60 or above are shown here.</b> Students see nothing until you publish it.</p>
          <p>If you do not publish a find, it is deleted on its own: 5 days after it was found when it has no apply-by date, or when its apply-by date passes.</p>
        </div>
      </div>

      <div className="fh-run" role="status">
        {busy === "find" ? <span><LoaderCircle size={14} className="spin" /> Reading {pages.length} programme pages and the company boards… {elapsed}s (usually under a minute). Please keep this page open.</span>
          : last ? <span><b>Last search:</b> {when(last.ran_at)} ({last.trigger === "daily" ? "daily" : "by an admin"}) · {summary(last.report)} · {last.added} new{last.report?.below_cutoff ? ` · ${last.report.below_cutoff} under 60 left out` : ""}</span>
          : <span>No search has run yet. Press <b>Find research now</b>.</span>}
      </div>

      <div className="opp-read-row">
        <button type="button" className="btn-s clay" disabled={doing} onClick={() => run("find", findResearchNow)}>
          {busy === "find" ? <><LoaderCircle size={14} className="spin" /> Searching…</> : <><Search size={14} /> Find research now</>}
        </button>
      </div>

      {msg && <p className={`form-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}

      <details className="fi-companies">
        <summary><Globe size={14} /> Official programme pages read ({pages.length})</summary>
        <p className="audience">Each page is read once a day, and only if its site&apos;s robots.txt allows it. A programme may have a second page on the same site (for example its dates); both are read together. A draft is made when the page shows an apply-by date still ahead, or says applications are open for this year. Company research roles come from the job boards on the internships page&apos;s company list.</p>
        <ul className="fi-co-list">
          {pages.map((p) => (
            <li key={p.id}>
              <span><b>{p.name}</b> · {p.organiser} · {PAGE_KIND[p.kind]} · <a href={p.url} target="_blank" rel="noopener noreferrer">page <ExternalLink size={11} /></a>{p.also_url && <> · <a href={p.also_url} target="_blank" rel="noopener noreferrer">second page <ExternalLink size={11} /></a></>}
                <span className="fh-meta">{statusOf[p.id] ? `Last read: ${statusOf[p.id]}` : "Not read yet"}</span></span>
              <span className="fi-co-actions">
                <button type="button" className="btn-s ghost" disabled={doing} onClick={() => { if (confirm(`Stop reading ${p.name}?`)) run("unpage", () => removeResearchPage({ id: p.id })); }} aria-label={`Remove ${p.name}`}><Trash2 size={13} /></button>
              </span>
            </li>
          ))}
        </ul>
        <form className="fi-co-add" onSubmit={(e) => { e.preventDefault(); run("page", () => addResearchPage(pg)); }}>
          <input value={pg.name} onChange={(e) => setPg({ ...pg, name: e.target.value })} placeholder="Programme, e.g. SURGE" aria-label="Programme name" maxLength={120} />
          <input value={pg.organiser} onChange={(e) => setPg({ ...pg, organiser: e.target.value })} placeholder="Run by, e.g. IIT Kanpur" aria-label="Run by" maxLength={160} />
          <input value={pg.url} onChange={(e) => setPg({ ...pg, url: e.target.value })} placeholder="https://… official page" aria-label="Official page address" maxLength={500} />
          <input value={pg.alsoUrl} onChange={(e) => setPg({ ...pg, alsoUrl: e.target.value })} placeholder="Second page, e.g. its dates (optional)" aria-label="Second page address" maxLength={500} />
          <input value={pg.keyword} onChange={(e) => setPg({ ...pg, keyword: e.target.value })} placeholder="Keyword (optional)" aria-label="Keyword to look for on a busy page" maxLength={80} />
          <select value={pg.kind} onChange={(e) => setPg({ ...pg, kind: e.target.value })} aria-label="Kind">{Object.entries(PAGE_KIND).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button type="submit" className="btn-s" disabled={doing || !pg.name || !pg.organiser || !pg.url}>{busy === "page" ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />} Add</button>
        </form>
      </details>

      {found.length === 0 ? <p className="audience">Nothing waiting. New opportunities scoring 60 or above appear after a search.{hidden ? ` (${hidden} found ${hidden === 1 ? "draft now scores" : "drafts now score"} under 60, so ${hidden === 1 ? "it is" : "they are"} not shown.)` : ""}</p> : (
        <>
          <div className="fh-filters" role="search" aria-label="Search the finds">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, institute or field" aria-label="Search" />
          </div>
          <div className="opp-read-row fh-count">
            <span>Showing {shown.length} of {found.length}{picked.size ? ` · ${picked.size} ticked` : ""}{hidden ? ` · ${hidden} under 60 not shown` : ""}</span>
            <button type="button" className="btn-s" disabled={doing || !shown.length} onClick={() => setPicked(new Set([...picked, ...shown.map((h) => h.id)]))}>Select all shown</button>
            <button type="button" className="btn-s ghost" disabled={doing || !picked.size} onClick={() => setPicked(new Set())}>Clear</button>
          </div>
          <ul className="opp-tick-list">
            {shown.map((h) => (
              <li key={h.id}>
                <label className="opp-check">
                  <input type="checkbox" checked={picked.has(h.id)} onChange={() => toggle(h.id)} disabled={doing} />
                  <span>
                    <Link href={`/dashboard/research/manage/${h.id}`}>{h.title}</Link>
                    <span className="fh-meta">
                      {h.organiser} · {h.field || "Field not set"}{h.funding_note ? ` · ${h.funding_note}` : ""} · {h.deadline ? `Apply by ${day(h.deadline)}` : `No apply-by date: deleted on ${day(h.expires)} unless published`} ·{" "}
                      {h.source_url ? <a href={h.source_url} target="_blank" rel="noopener noreferrer">{SOURCE[h.source]} <ExternalLink size={12} /></a> : SOURCE[h.source]}
                    </span>
                    <span className="fh-badges">
                      <button type="button" className="fh-trust trusted" onClick={(e) => { e.preventDefault(); setOpen(open === h.id ? null : h.id); }} aria-expanded={open === h.id}>
                        <ShieldCheck size={12} /> Trust {h.score}/100{h.flags.length ? ` · ${h.flags.length} red flag${h.flags.length === 1 ? "" : "s"}` : ""}
                      </button>
                    </span>
                    {open === h.id && (
                      <ul className="fh-checks">
                        {h.flags.map((x) => <li key={x.key} className="bad flag"><XCircle size={14} /> <span>{x.label}</span> <b className="fi-pts">{x.points}</b></li>)}
                        {h.checks.map((c) => (
                          <li key={c.key} className={c.ok === true ? "ok" : c.ok === false ? "bad" : "unknown"}>
                            {c.ok === true ? <CheckCircle2 size={14} /> : c.ok === false ? <XCircle size={14} /> : <CircleHelp size={14} />} <span>{c.label}</span> <b className="fi-pts">+{c.points}/{c.max}</b>
                          </li>
                        ))}
                      </ul>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <label className="opp-check">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={doing} />
            <span>I have opened the selected opportunities, checked them on the official page, and approve them. Show them to every verified student.</span>
          </label>
          <div className="opp-read-row">
            <button type="button" className="btn" disabled={doing || !confirmed || picked.size === 0}
              onClick={() => run("publish", () => publishFoundResearch({ ids: [...picked], confirmed }))}>
              {busy === "publish" ? "Publishing…" : `Publish selected (${picked.size})`}
            </button>
            <button type="button" className="btn-s ghost" disabled={doing || picked.size === 0} onClick={() => { if (confirm(`Delete ${picked.size} find${picked.size === 1 ? "" : "s"}? They will not be added again.`)) run("discard", () => discardFoundResearch({ ids: [...picked] })); }}>
              <Trash2 size={14} /> Delete selected
            </button>
          </div>
        </>
      )}
    </section>
  );
}
