"use client";
import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, ExternalLink, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { addClubLead, deleteClub, removeClubLead, saveClub } from "../../app/dashboard/admin/actions";
import { CLUB_CATEGORIES, categoryLabel } from "../../lib/clubs/meta";
import "../../app/dashboard/clubs.css";

// One line per club; leads and delete show only for the club that is opened.
export default function ClubAdmin({ clubs, isSuper }) {
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);
  const shown = clubs.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div className="club-bar">
        <label className="club-search"><Search size={16} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${clubs.length} clubs`} aria-label="Search clubs" />
        </label>
        <button type="button" className="btn-s" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? <X size={16} /> : <Plus size={16} />} {adding ? "Close" : "New club"}</button>
      </div>
      {adding && <NewClub />}
      {!shown.length ? <p className="audience">{clubs.length ? "No club by that name." : "No clubs yet."}</p> : (
        <div className="club-list">
          {shown.map((c) => <ClubRow key={c.id} club={c} isSuper={isSuper} open={openId === c.id} onToggle={() => setOpenId(openId === c.id ? null : c.id)} />)}
        </div>
      )}
    </>
  );
}

function NewClub() {
  const [state, action, pending] = useActionState(saveClub, null);
  return (
    <form action={action} className="club-new">
      <div className="field"><label htmlFor="cn">Name</label><input id="cn" name="name" type="text" required placeholder="e.g. Astronomy Club" /></div>
      <div className="field"><label htmlFor="cd">Description (optional)</label><input id="cd" name="description" type="text" /></div>
      <div className="field narrow"><label htmlFor="ck">Category</label><select id="ck" name="category" defaultValue="other">{CLUB_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
      <div className="field narrow"><label htmlFor="cc">Colour</label><input id="cc" name="color" type="color" defaultValue="#e8603c" /></div>
      <button className="btn small" disabled={pending}>Add club</button>
      {state?.error && <p className="form-msg err" role="alert">{state.error}</p>}
      {state?.ok && <p className="form-msg" role="status">Club added.</p>}
    </form>
  );
}

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function ClubRow({ club, isSuper, open, onToggle }) {
  const [list, setList] = useState(club.leads);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  if (gone) return null;

  const add = (e) => {
    e.preventDefault();
    start(async () => {
      const r = await addClubLead(club.id, email);
      if (r?.error) return setMsg(r.error);
      setMsg("Lead added."); setList([...list, { user_id: r.user_id, name: r.name }]); setEmail("");
    });
  };
  const remove = (l) => start(async () => { const r = await removeClubLead(club.id, l.user_id); if (r?.error) setMsg(r.error); else setList(list.filter((x) => x !== l)); });
  const destroy = () => {
    if (confirm(`Delete ${club.name}? Followers and leads are removed too.`)) start(async () => { const r = await deleteClub(club.id); if (r?.error) setMsg(r.error); else setGone(true); });
  };

  return (
    <div className="club-row">
      <button type="button" aria-expanded={open} onClick={onToggle}>
        <i className="club-dot" style={{ background: club.color }} />
        <b>{club.name}</b>
        <small>{club.category ? `${categoryLabel(club.category)} · ` : ""}{count(club.followers, "follower")} · {list.length ? count(list.length, "lead") : "no lead"}</small>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="club-manage">
          {club.description && <p>{club.description}</p>}
          <div className="club-leads">
            <b>Leads:</b> {!list.length && <span className="audience">none yet</span>}
            {list.map((l) => (
              <span key={l.user_id} className="club-tag">{l.name}
                {isSuper && <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} aria-label={`Remove ${l.name}`} disabled={pending} onClick={() => remove(l)}><X size={14} /></button>}
              </span>
            ))}
          </div>
          {isSuper && (
            <form className="club-add" onSubmit={add}>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Student email to make a lead" aria-label={`Add a lead to ${club.name}`} />
              <button className="btn-s" disabled={pending}><Plus size={16} /> Add lead</button>
            </form>
          )}
          <div className="notice-actions" style={{ margin: 0 }}>
            {club.slug && <Link className="btn-s" href={`/dashboard/clubs/${club.slug}`}><ExternalLink size={14} /> Open page</Link>}
            {club.slug && <Link className="btn-s" href={`/dashboard/clubs/${club.slug}/edit`}><Pencil size={14} /> Edit page</Link>}
            <button type="button" className="btn-s ghost" disabled={pending} onClick={destroy}><Trash2 size={16} /> Delete club</button>
            {msg && <span className="inline-msg" role="status">{msg}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
