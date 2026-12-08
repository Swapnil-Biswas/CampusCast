"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Building2, CheckCircle2, CircleHelp, ExternalLink, LoaderCircle, Plus, Search, ShieldAlert, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { addFinderCompany, discardFoundInternships, findInternshipsNow, publishFoundInternships, removeFinderCompany, setFinderCompanyKind } from "../../app/dashboard/internships/manage/finder-actions";

const SOURCE = { unstop: "Unstop", greenhouse: "Company board (Greenhouse)", lever: "Company board (Lever)", ashby: "Company board (Ashby)" };
const SHORT = { unstop: "Unstop", greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby" };
const KIND = { top: "Big tech", yc: "YC startup", startup: "Tech startup", mid: "Mid-sized tech" };
const KIND_ALL = { ...KIND, unstop: "Listed on Unstop", other: "Other company" };
const PLACE = { bengaluru: "Bengaluru", india: "Elsewhere in India", remote: "Remote (worldwide)" };
const BRANCHES = ["CSE", "ISE", "AI/ML", "AI/DS", "CSBS", "ECE", "ETE", "EEE", "Mechanical"];
const LEVEL = { trusted: "Looks trusted", check: "Check before publishing", low: "Low trust" };
const MODE = { onsite: "On site", remote: "Remote", hybrid: "Hybrid" };
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—");
const day = (d) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : null);
const report = (r) => Object.entries(r || {}).filter(([k]) => SHORT[k]).map(([k, v]) => `${SHORT[k]} ${typeof v === "number" ? v : "✗"}`).join(" · ");
const pay = (h) => (h.stipend === null ? "Stipend not stated" : h.stipend === 0 ? "Unpaid" : `₹${h.stipend.toLocaleString("en-IN")} a month`);

// The finder's internships, for an admin to search, check and publish (or discard). Students see none of them until then.
export default function FoundInternships({ found, runs = [], companies = [] }) {
  const router = useRouter();
  const [picked, setPicked] = useState(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [confirmedLow, setConfirmedLow] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [open, setOpen] = useState(null);
  const [f, setF] = useState({ q: "", site: "", level: "", kind: "", place: "", branch: "", mode: "", paid: false });
  const [co, setCo] = useState({ ats: "greenhouse", slug: "", name: "", kind: "startup" });
  const [pending, start] = useTransition();
  const doing = pending || !!busy;

  useEffect(() => {                                      // a visible clock while a search runs
    if (!busy) return undefined;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return found.filter((h) => {
      if (f.site && h.source !== f.site) return false;
      if (f.level && h.level !== f.level) return false;
      if (f.mode && h.work_mode !== f.mode) return false;
      if (f.paid && !(h.stipend > 0)) return false;
      if (f.kind && h.kind !== f.kind) return false;
      if (f.place && h.place !== f.place) return false;
      if (f.branch && !(h.branches.includes(f.branch) || h.branches.includes("All engineering branches"))) return false;
      return !q || [h.title, h.organiser, h.location].some((x) => String(x || "").toLowerCase().includes(q));
    });
  }, [found, f]);
  const counts = useMemo(() => ({
    trusted: found.filter((h) => h.level === "trusted").length, check: found.filter((h) => h.level === "check").length,
    low: found.filter((h) => h.level === "low").length,
    kind: Object.fromEntries(Object.keys(KIND_ALL).map((k) => [k, found.filter((h) => h.kind === k).length])),
    place: Object.fromEntries(Object.keys(PLACE).map((k) => [k, found.filter((h) => h.place === k).length])),
  }), [found]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const run = (kind, fn) => start(async () => {
    setBusy(kind); setMsg(null);
    const r = await fn();
    setBusy("");
    if (r?.error) setMsg({ err: true, text: r.error });
    else if (kind === "find") setMsg({ text: `Search finished in ${r.seconds}s. ${report(r.report)}. ${r.found} open internships found, ${r.added} new added as drafts (the rest were already here or discarded).${r.report?.failed ? ` Not answering: ${r.report.failed.join("; ")}.` : ""}` });
    else if (kind === "publish") {
      const bad = r.results.filter((x) => !x.ok);
      setMsg({ err: bad.length > 0, text: `${r.published} published.${bad.length ? ` Not published: ${bad.map((b) => `${found.find((x) => x.id === b.id)?.title} (${b.error})`).join("; ")}` : ""}` });
    } else if (kind === "discard") setMsg({ text: `${r.removed} discarded. They will not be added again.` });
    else if (kind === "company") { setMsg({ text: "Company added. Its internships will be found in the next search." }); setCo({ ...co, slug: "", name: "" }); }
    else if (kind === "cokind") setMsg({ text: "Company type changed." });
    else if (kind === "uncompany") setMsg({ text: "Company removed from the list." });
    if (!r?.error && (kind === "publish" || kind === "discard")) { setPicked(new Set()); setConfirmed(false); setConfirmedLow(false); }
    router.refresh();
  });

  const last = runs[0];
  const pickedLow = [...picked].filter((id) => found.find((h) => h.id === id)?.level === "low").length;
  const pickedCheck = [...picked].filter((id) => found.find((h) => h.id === id)?.level === "check").length;

  return (
    <section className="opp-panel oppr found-hk found-int" aria-label="Internships found online">
      <div className="oppr-head">
        <span className="oppr-badge" aria-hidden="true"><Search size={20} /></span>
        <div>
          <h2>Found online ({found.length} waiting for review)</h2>
          <p>Every morning at 6:15 CampusCast looks for <b>tech and engineering internships</b> that engineering students (CSE, ISE, AI/ML, AI/DS, CSBS, ECE, EEE, Mechanical…) can apply for: in Bengaluru, elsewhere in India, or remote and open worldwide. It reads Unstop&apos;s public internship list and the job boards of the big tech companies, YC startups, tech startups and mid-sized tech companies below. Each internship gets a trust score out of 100, with the reasons. Students see none of them until you publish.</p>
        </div>
      </div>

      <div className="fh-run" role="status">
        {busy === "find" ? <span><LoaderCircle size={14} className="spin" /> Searching Unstop and {companies.length} company boards… {elapsed}s (usually under a minute). Please keep this page open.</span>
          : last ? <span><b>Last search:</b> {when(last.ran_at)} ({last.trigger === "daily" ? "daily" : "by an admin"}) · {report(last.report)} · {last.added} new</span>
          : <span>No search has run yet. Press <b>Find internships now</b>.</span>}
      </div>

      <div className="opp-read-row">
        <button type="button" className="btn-s clay" disabled={doing} onClick={() => run("find", findInternshipsNow)}>
          {busy === "find" ? <><LoaderCircle size={14} className="spin" /> Searching…</> : <><Search size={14} /> Find internships now</>}
        </button>
      </div>

      {msg && <p className={`form-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}

      <details className="fi-companies">
        <summary><Building2 size={14} /> Company job boards read ({companies.length})</summary>
        <p className="audience">These are the companies&apos; own hiring pages, so what they list is posted by the company itself. Big companies mostly list internships in the US; only their roles in India or remote worldwide are kept. To add a tech company that uses Greenhouse, Lever or Ashby, write the last part of its jobs address: <b>groww</b> in job-boards.greenhouse.io/groww, <b>cred</b> in jobs.lever.co/cred, <b>plane</b> in jobs.ashbyhq.com/plane.</p>
        {Object.entries(KIND).concat([["", "Type not set"]]).map(([k, label]) => {
          const list = companies.filter((c) => (c.kind || "") === k);
          return !list.length ? null : (
            <div key={k || "none"}>
              <h3 className="fi-co-head">{label} ({list.length})</h3>
              <ul className="fi-co-list">
                {list.map((c) => (
                  <li key={c.id}>
                    <span><b>{c.name}</b> · {SHORT[c.ats]} / {c.slug}</span>
                    <span className="fi-co-actions">
                      <select value={c.kind || ""} disabled={doing} onChange={(e) => run("cokind", () => setFinderCompanyKind({ id: c.id, kind: e.target.value }))} aria-label={`Type of ${c.name}`}>
                        {!c.kind && <option value="">Type…</option>}
                        {Object.entries(KIND).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                      <button type="button" className="btn-s ghost" disabled={doing} onClick={() => { if (confirm(`Stop reading ${c.name}'s job board?`)) run("uncompany", () => removeFinderCompany({ id: c.id })); }} aria-label={`Remove ${c.name}`}><Trash2 size={13} /></button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <form className="fi-co-add" onSubmit={(e) => { e.preventDefault(); run("company", () => addFinderCompany(co)); }}>
          <select value={co.ats} onChange={(e) => setCo({ ...co, ats: e.target.value })} aria-label="Job board"><option value="greenhouse">Greenhouse</option><option value="lever">Lever</option><option value="ashby">Ashby</option></select>
          <input value={co.slug} onChange={(e) => setCo({ ...co, slug: e.target.value })} placeholder="Board name, e.g. groww" aria-label="Board name" maxLength={80} />
          <input value={co.name} onChange={(e) => setCo({ ...co, name: e.target.value })} placeholder="Company name" aria-label="Company name" maxLength={120} />
          <select value={co.kind} onChange={(e) => setCo({ ...co, kind: e.target.value })} aria-label="Company type">{Object.entries(KIND).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button type="submit" className="btn-s" disabled={doing || !co.slug || !co.name}>{busy === "company" ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />} Add</button>
        </form>
      </details>

      {found.length > 0 && (
        <div className="fh-filters" role="search" aria-label="Filter the found internships">
          <input type="search" value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search role, company or city" aria-label="Search" />
          <select value={f.site} onChange={(e) => set("site", e.target.value)} aria-label="Site"><option value="">All sites</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select value={f.level} onChange={(e) => set("level", e.target.value)} aria-label="Trust score">
            <option value="">Any score</option>
            <option value="trusted">Looks trusted: 75 and above ({counts.trusted})</option>
            <option value="check">Check before publishing: 50 to 74 ({counts.check})</option>
            <option value="low">Low trust: under 50 ({counts.low})</option>
          </select>
          <select value={f.kind} onChange={(e) => set("kind", e.target.value)} aria-label="Company type">
            <option value="">Any company</option>
            {Object.entries(KIND_ALL).filter(([k]) => counts.kind[k]).map(([k, v]) => <option key={k} value={k}>{v} ({counts.kind[k]})</option>)}
          </select>
          <select value={f.place} onChange={(e) => set("place", e.target.value)} aria-label="Where">
            <option value="">Anywhere</option>
            {Object.entries(PLACE).map(([k, v]) => <option key={k} value={k}>{v} ({counts.place[k]})</option>)}
          </select>
          <select value={f.branch} onChange={(e) => set("branch", e.target.value)} aria-label="Branch"><option value="">Any branch</option>{BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}</select>
          <select value={f.mode} onChange={(e) => set("mode", e.target.value)} aria-label="Work mode"><option value="">Any work mode</option>{Object.entries(MODE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="fh-chip"><input type="checkbox" checked={f.paid} onChange={(e) => set("paid", e.target.checked)} /> Paid only</label>
        </div>
      )}

      {found.length === 0 ? <p className="audience">Nothing waiting. New internships appear after the next search.</p> : (
        <>
          <div className="opp-read-row fh-count">
            <span>Showing {shown.length} of {found.length}{picked.size ? ` · ${picked.size} ticked` : ""}</span>
            <button type="button" className="btn-s" disabled={doing || !shown.length} onClick={() => setPicked(new Set([...picked, ...shown.map((h) => h.id)]))}>Select all shown</button>
            <button type="button" className="btn-s ghost" disabled={doing || !picked.size} onClick={() => setPicked(new Set())}>Clear</button>
          </div>
          <ul className="opp-tick-list">
            {shown.slice(0, 150).map((h) => (
              <li key={h.id}>
                <label className="opp-check">
                  <input type="checkbox" checked={picked.has(h.id)} onChange={() => toggle(h.id)} disabled={doing} />
                  <span>
                    <Link href={`/dashboard/internships/manage/${h.id}`}>{h.title}</Link>
                    <span className="fh-meta">
                      {h.organiser} · {h.work_mode === "remote" ? "Remote" : h.location || "Place not stated"} · {pay(h)}{h.duration ? ` · ${h.duration}` : ""} · {h.deadline ? `Apply by ${day(h.deadline)}` : "No apply-by date"} ·{" "}
                      {h.source_url ? <a href={h.source_url} target="_blank" rel="noopener noreferrer">{SOURCE[h.source]} <ExternalLink size={12} /></a> : SOURCE[h.source]}
                    </span>
                    <span className="fh-meta">For: {h.branches.join(", ")}</span>
                    <span className="fh-badges">
                      <span className={`fi-kind ${h.kind}`}>{KIND_ALL[h.kind]}</span>
                      <span className="fi-kind place">{PLACE[h.place]}</span>
                      <button type="button" className={`fh-trust ${h.level}`} onClick={(e) => { e.preventDefault(); setOpen(open === h.id ? null : h.id); }} aria-expanded={open === h.id}>
                        {h.level === "trusted" ? <ShieldCheck size={12} /> : h.level === "low" ? <ShieldAlert size={12} /> : <AlertTriangle size={12} />}
                        {" "}Trust {h.score}/100 · {LEVEL[h.level]}{h.flags.length ? ` · ${h.flags.length} red flag${h.flags.length === 1 ? "" : "s"}` : ""}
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
          {shown.length > 150 && <p className="audience">Showing the first 150. Use the search or filters to narrow it down.</p>}
          <label className="opp-check">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={doing} />
            <span>I have opened the selected internships and checked them against their listing. Show them to every verified student.</span>
          </label>
          {pickedCheck > 0 && <p className="form-msg" role="status">{pickedCheck} of the ticked internships scored 50 to 74. Open their reasons before publishing.</p>}
          {pickedLow > 0 && (
            <label className="opp-check fi-low">
              <input type="checkbox" checked={confirmedLow} onChange={(e) => setConfirmedLow(e.target.checked)} disabled={doing} />
              <span>{pickedLow} ticked internship{pickedLow === 1 ? " has" : "s have"} low trust (under 50). I checked {pickedLow === 1 ? "it" : "them"} myself and still want to publish.</span>
            </label>
          )}
          <div className="opp-read-row">
            <button type="button" className="btn" disabled={doing || !confirmed || picked.size === 0 || (pickedLow > 0 && !confirmedLow)}
              onClick={() => run("publish", () => publishFoundInternships({ ids: [...picked], confirmed, confirmedLow }))}>
              {busy === "publish" ? "Publishing…" : `Publish selected (${picked.size})`}
            </button>
            <button type="button" className="btn-s ghost" disabled={doing || picked.size === 0} onClick={() => { if (confirm(`Discard ${picked.size} internship${picked.size === 1 ? "" : "s"}? They will not be added again.`)) run("discard", () => discardFoundInternships({ ids: [...picked] })); }}>
              <Trash2 size={14} /> Discard selected
            </button>
          </div>
        </>
      )}
    </section>
  );
}
