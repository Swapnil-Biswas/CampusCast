"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, CircleHelp, ExternalLink, LoaderCircle, Search, ShieldCheck, Sparkles, Trash2, XCircle } from "lucide-react";
import { discardFound, fillDetailsNow, findHackathonsNow, publishFound } from "../../app/dashboard/hackathons/manage/finder-actions";

const SOURCE = { devfolio: "Devfolio", devpost: "Devpost", hackerearth: "HackerEarth", unstop: "Unstop", hack4hack: "Hack4Hack" };
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—");
const DAY = 864e5;
const NEAR = /bengaluru|bangalore|karnataka/i;
const report = (r) => Object.entries(r || {}).map(([k, v]) => `${SOURCE[k] || k} ${typeof v === "number" ? v : "✗"}`).join(" · ");

// The finder's drafts, for an admin to search, check and publish (or discard). Students see none of them until then.
export default function FoundHackathons({ found, runs = [], hidden = { waiting: 0, tooFew: 0 }, minDetails = 10 }) {
  const router = useRouter();
  const [picked, setPicked] = useState(new Set());
  const [confirmed, setConfirmed] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [open, setOpen] = useState(null);
  const [f, setF] = useState({ q: "", site: "", mode: "", near: false, free: false, soon: false, trust: "", state: "" });
  const [pending, start] = useTransition();
  const doing = pending || !!busy;

  useEffect(() => {                                      // a visible clock while a search or reading runs
    if (!busy) return undefined;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase(), now = Date.now();
    return found.filter((h) => {
      if (f.site && h.source !== f.site) return false;
      if (f.mode && h.mode !== f.mode) return false;
      if (f.near && !NEAR.test(h.location || "")) return false;
      if (f.free && h.fee !== 0) return false;
      if (f.soon && new Date(h.deadline).getTime() > now + 7 * DAY) return false;
      if (f.trust && h.trust !== f.trust) return false;
      if (f.state && h.state !== f.state) return false;
      return !q || [h.title, h.organizer, h.location, ...(h.tracks || [])].some((x) => String(x || "").toLowerCase().includes(q));
    }).sort((a, b) => (NEAR.test(a.location || "") ? 0 : 1) - (NEAR.test(b.location || "") ? 0 : 1) || a.deadline.localeCompare(b.deadline));
  }, [found, f]);
  const counts = useMemo(() => ({
    trusted: found.filter((h) => h.trust === "trusted").length, near: found.filter((h) => NEAR.test(h.location || "")).length,
    waiting: found.filter((h) => h.state === "waiting").length + hidden.waiting,
  }), [found, hidden.waiting]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const run = (kind, fn) => start(async () => {
    setBusy(kind); setMsg(null);
    const r = await fn();
    setBusy("");
    if (r?.error) setMsg({ err: true, text: r.error });
    else if (kind === "find") setMsg({ text: `Search finished in ${r.seconds}s. ${report(r.report)}. ${r.found} open hackathons found, ${r.added} new added as drafts (the rest were already here or discarded).` });
    else if (kind === "fill") {
      const ok = r.results.filter((x) => x.ok), bad = r.results.filter((x) => !x.ok);
      const read = ok.filter((x) => !x.listingOnly), only = ok.filter((x) => x.listingOnly);
      setMsg({ err: !ok.length && bad.length > 0, text: !r.results.length ? "Every found hackathon already has its details."
        : [read.length && `Details filled for ${read.map((x) => `${x.title} (${x.filled.length} fields)`).join(", ")}.`,
          only.length && `Listing details only for ${only.map((x) => x.title).join(", ")} (the site does not allow its page to be read).`,
          bad.length && `Could not read: ${bad.map((b) => `${b.title} (${b.error})`).join("; ")}`].filter(Boolean).join(" ") });
    } else if (kind === "publish") {
      const bad = r.results.filter((x) => !x.ok);
      setMsg({ err: bad.length > 0, text: `${r.published} published.${bad.length ? ` Not published: ${bad.map((b) => `${found.find((x) => x.id === b.id)?.title} (${b.error})`).join("; ")}` : ""}` });
    } else setMsg({ text: `${r.removed} discarded. They will not be added again.` });
    if (!r?.error && kind !== "find" && kind !== "fill") { setPicked(new Set()); setConfirmed(false); }
    router.refresh();
  });

  const last = runs[0];
  const pickedUntrusted = [...picked].filter((id) => found.find((h) => h.id === id)?.trust !== "trusted").length;

  return (
    <section className="opp-panel oppr found-hk" aria-label="Hackathons found online">
      <div className="oppr-head">
        <span className="oppr-badge" aria-hidden="true"><Search size={20} /></span>
        <div>
          <h2>Found online ({found.length} ready for review)</h2>
          <p>Every morning at 6:00 CampusCast reads Devfolio, Unstop, Hack4Hack, Devpost and HackerEarth for open hackathons in India or online. Each one is saved as a draft with its checks. Only hackathons with at least {minDetails} of the form&apos;s 22 details are shown here. Students see none of them until you publish.</p>
        </div>
      </div>

      <div className="fh-run" role="status">
        {busy === "find" ? <span><LoaderCircle size={14} className="spin" /> Searching the five sites… {elapsed}s (usually under a minute). Please keep this page open.</span>
          : busy === "fill" ? <span><LoaderCircle size={14} className="spin" /> Reading the next listings… {elapsed}s</span>
          : last ? <span><b>Last search:</b> {when(last.ran_at)} ({last.trigger === "daily" ? "daily" : "by an admin"}) · {report(last.report)} · {last.added} new</span>
          : <span>No search has run yet. Press <b>Find hackathons now</b>.</span>}
      </div>

      <div className="opp-read-row">
        <button type="button" className="btn-s clay" disabled={doing} onClick={() => run("find", findHackathonsNow)}>
          {busy === "find" ? <><LoaderCircle size={14} className="spin" /> Searching…</> : <><Search size={14} /> Find hackathons now</>}
        </button>
        {counts.waiting > 0 && (
          <button type="button" className="btn-s" disabled={doing} onClick={() => run("fill", fillDetailsNow)} title="The AI reads the next few official listings (it also runs by itself every 10 minutes)">
            {busy === "fill" ? <><LoaderCircle size={14} className="spin" /> Reading listings…</> : <><Sparkles size={14} /> Fill details now ({counts.waiting} waiting)</>}
          </button>
        )}
      </div>

      {msg && <p className={`form-msg${msg.err ? " err" : ""}`} role="status">{msg.text}</p>}

      {(hidden.waiting > 0 || hidden.tooFew > 0) && (
        <p className="fh-hidden">
          Not shown:{" "}
          {hidden.waiting > 0 && <><b>{hidden.waiting}</b> still waiting for their details (each appears here once it has {minDetails} of 22)</>}
          {hidden.waiting > 0 && hidden.tooFew > 0 && " · "}
          {hidden.tooFew > 0 && <><b>{hidden.tooFew}</b> with fewer than {minDetails} details after reading their listing (not enough to publish)</>}
        </p>
      )}

      {found.length > 0 && (
        <div className="fh-filters" role="search" aria-label="Filter the found hackathons">
          <input type="search" value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search name, organiser, city or track" aria-label="Search" />
          <select value={f.site} onChange={(e) => set("site", e.target.value)} aria-label="Site"><option value="">All sites</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select value={f.mode} onChange={(e) => set("mode", e.target.value)} aria-label="Mode"><option value="">Any mode</option><option value="offline">In person</option><option value="hybrid">Hybrid</option><option value="online">Online</option></select>
          <select value={f.trust} onChange={(e) => set("trust", e.target.value)} aria-label="Checks"><option value="">All checks</option><option value="trusted">Trusted ({counts.trusted})</option><option value="check">Check carefully</option></select>
          <select value={f.state} onChange={(e) => set("state", e.target.value)} aria-label="Details"><option value="">Any details</option><option value="filled">Details filled</option><option value="waiting">Waiting for details</option><option value="listing">Listing only</option><option value="failed">Could not read</option></select>
          <label className="fh-chip"><input type="checkbox" checked={f.near} onChange={(e) => set("near", e.target.checked)} /> Karnataka ({counts.near})</label>
          <label className="fh-chip"><input type="checkbox" checked={f.free} onChange={(e) => set("free", e.target.checked)} /> Free entry</label>
          <label className="fh-chip"><input type="checkbox" checked={f.soon} onChange={(e) => set("soon", e.target.checked)} /> Closes within 7 days</label>
        </div>
      )}

      {found.length === 0 ? <p className="audience">{hidden.waiting ? `None is ready yet. Press "Fill details now" (it also runs by itself every 10 minutes); each hackathon appears once it has ${minDetails} details.` : "Nothing waiting. New ones appear after the next search."}</p> : (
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
                    <Link href={`/dashboard/hackathons/manage/${h.id}`}>{h.title}</Link>
                    <span className="fh-meta">
                      {h.organizer && !/^Listed on /.test(h.organizer) ? `${h.organizer} · ` : ""}{h.mode === "online" ? "Online" : h.location || "Venue not stated"} · Registration closes {when(h.deadline)}
                      {h.fee === 0 ? " · Free" : h.fee > 0 ? ` · ₹${h.fee.toLocaleString("en-IN")} entry` : ""}{h.prize ? ` · ${h.prize}` : ""} ·{" "}
                      {h.source_url ? <a href={h.source_url} target="_blank" rel="noopener noreferrer">{SOURCE[h.source]} <ExternalLink size={12} /></a> : SOURCE[h.source]}
                    </span>
                    <span className="fh-badges">
                      <button type="button" className={`fh-trust ${h.trust}`} onClick={(e) => { e.preventDefault(); setOpen(open === h.id ? null : h.id); }} aria-expanded={open === h.id}>
                        {h.trust === "trusted" ? <><ShieldCheck size={12} /> Trusted</> : <><AlertTriangle size={12} /> Check carefully</>}
                        {" · "}{h.checks.filter((c) => c.ok === true).length}/{h.checks.length} checks
                      </button>
                      <span className={`fh-state ${h.state}`} title={h.error || ""}>
                        {h.state === "filled" ? `Details read · ${h.filled}/${h.of}` : h.state === "listing" ? `Listing details only · ${h.filled}/${h.of}` : h.state === "failed" ? "Could not read: fill in by hand" : `Waiting for details · ${h.filled}/${h.of}`}
                      </span>
                    </span>
                    {open === h.id && (
                      <ul className="fh-checks">
                        {h.checks.map((c) => (
                          <li key={c.key} className={c.ok === true ? "ok" : c.ok === false ? "bad" : "unknown"}>
                            {c.ok === true ? <CheckCircle2 size={14} /> : c.ok === false ? <XCircle size={14} /> : <CircleHelp size={14} />} {c.label}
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
            <span>I have opened and checked the selected hackathons against their official listing. Show them to every verified student.</span>
          </label>
          {pickedUntrusted > 0 && <p className="form-msg err" role="status">{pickedUntrusted} of the ticked hackathons are marked "Check carefully". Open their checks before publishing.</p>}
          <div className="opp-read-row">
            <button type="button" className="btn" disabled={doing || !confirmed || picked.size === 0} onClick={() => run("publish", () => publishFound({ ids: [...picked], confirmed }))}>
              {busy === "publish" ? "Publishing…" : `Publish selected (${picked.size})`}
            </button>
            <button type="button" className="btn-s ghost" disabled={doing || picked.size === 0} onClick={() => { if (confirm(`Discard ${picked.size} hackathon${picked.size === 1 ? "" : "s"}? They will not be added again.`)) run("discard", () => discardFound({ ids: [...picked] })); }}>
              <Trash2 size={14} /> Discard selected
            </button>
          </div>
        </>
      )}
    </section>
  );
}
