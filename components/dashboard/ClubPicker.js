"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { setClubFollows } from "../../app/dashboard/official-actions";
import "../../app/dashboard/clubs.css";

const Dot = ({ color }) => <i className="club-dot" style={{ background: color }} />;

// The student's own clubs up front, everyone else under "Others", and one dialog to change the list.
// The dialog opens by itself the first time (nothing followed and never closed on this device).
export default function ClubPicker({ clubs, followed, userId }) {
  const router = useRouter();
  const dialog = useRef(null);
  const [picked, setPicked] = useState(() => new Set(followed));
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const seenKey = `cc_clubs_asked:${userId}`;

  const open = () => {
    setPicked(new Set(followed)); setQ(""); setMsg("");
    if (!dialog.current.open) dialog.current.showModal();
  };

  useEffect(() => {
    let seen = false;
    try { seen = Boolean(localStorage.getItem(seenKey)); } catch { /* storage blocked: ask again next time */ }
    if (!seen && !followed.length && clubs.length && !dialog.current.open) dialog.current.showModal();
  }, [seenKey, followed.length, clubs.length]);

  const remember = () => { try { localStorage.setItem(seenKey, "1"); } catch { /* ignore */ } };
  const toggle = (id) => setPicked((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next; });
  const save = () => start(async () => {
    const r = await setClubFollows([...picked]);
    if (r?.error) return setMsg(r.error);
    dialog.current.close();
    router.refresh();
  });

  const mine = clubs.filter((c) => followed.includes(c.id));
  const others = clubs.filter((c) => !followed.includes(c.id));
  const shown = clubs.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <section className="clubs" aria-label="Clubs">
      <div className="clubs-mine">
        <h2>Your clubs</h2>
        {mine.map((c) => <span key={c.id} className="club-tag"><Dot color={c.color} /> {c.name}</span>)}
        {!mine.length && <span className="audience">None yet</span>}
        <button type="button" className="btn-s" onClick={open}><Plus size={16} /> {mine.length ? "Edit" : "Choose clubs"}</button>
        <Link className="link-btn" href="/dashboard/clubs">See every club&apos;s page</Link>
      </div>
      {others.length > 0 && (
        <details className="clubs-others">
          <summary>Others · {others.length} <ChevronDown size={16} aria-hidden="true" /></summary>
          <ul>{others.map((c) => <li key={c.id}><Dot color={c.color} /> {c.name}</li>)}</ul>
        </details>
      )}

      <dialog ref={dialog} className="club-dialog" aria-labelledby="club-dialog-title" onClose={remember}>
        <header>
          <h2 id="club-dialog-title">Which clubs do you want to follow?</h2>
          <p>You will hear about their events and notices. Change this any time.</p>
          <label className="club-search"><Search size={16} aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clubs" aria-label="Search clubs" />
          </label>
        </header>
        <div className="club-options">
          {shown.map((c) => (
            <button type="button" key={c.id} className="club-option" aria-pressed={picked.has(c.id)} onClick={() => toggle(c.id)}>
              <Dot color={c.color} /> <span>{c.name}</span> {picked.has(c.id) ? <Check size={16} /> : <Plus size={16} />}
            </button>
          ))}
          {!shown.length && <p className="audience">No club by that name.</p>}
        </div>
        <footer>
          {msg && <p className="form-msg err" role="alert">{msg}</p>}
          <button type="button" className="btn-s ghost" onClick={() => dialog.current.close()}>{followed.length ? "Cancel" : "Skip for now"}</button>
          <button type="button" className="btn small" disabled={pending} onClick={save}>{pending ? "Saving..." : `Save${picked.size ? ` (${picked.size})` : ""}`}</button>
        </footer>
      </dialog>
    </section>
  );
}
