"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { createFoundItem, deleteFoundItem, setFoundStatus } from "../../app/dashboard/found/actions";
import { timeAgo } from "../../lib/dash/meta";
import { checkPhoto, FOUND_KINDS, PHOTO_BUCKET, photoPathFor } from "../../lib/found/validate";
import { useAct } from "./Common";

const COLOR = { lost: "#e8603c", found: "#8ec5d6" };

// One post on the board or the home page: the photo, what it is, and where and when (the poster's words).
export function FoundCard({ item, url }) {
  return (
    <Link className="notice" href={`/dashboard/found/${item.id}`} style={{ "--u": COLOR[item.kind], textDecoration: "none", color: "inherit" }}>
      {url && <img src={url} alt={item.name} loading="lazy" style={{ width: "100%", maxHeight: 220, objectFit: "cover", borderRadius: 10, marginBottom: 8 }} />}
      <div className="notice-top">
        <span className="pill soft" style={{ "--c": COLOR[item.kind] }}>{FOUND_KINDS[item.kind]}</span>
        {item.status === "returned" && <span className="pill soft" style={{ "--c": "#d9c8a8" }}>Returned</span>}
        <span className="when">{timeAgo(item.created_at)}</span>
      </div>
      <h3 className="notice-title">{item.name}</h3>
      <p>{item.details.length > 140 ? `${item.details.slice(0, 140)}…` : item.details}</p>
    </Link>
  );
}

// Home page strip: the newest open posts.
export function RecentFound({ items }) {
  if (!items.length) return null;
  return (
    <section aria-label="Recent lost and found" style={{ marginBottom: 20 }}>
      <div className="notice-top" style={{ justifyContent: "space-between" }}>
        <h2 style={{ fontFamily: "var(--font-d)" }}>Recent lost and found</h2>
        <Link href="/dashboard/found">See all</Link>
      </div>
      <div className="feed">{items.map((i) => <FoundCard key={i.id} item={i} url={i.url} />)}</div>
    </section>
  );
}

// Post form: pick Lost or Found, add one photo, a name, and a short note on where and when.
export function FoundForm({ userId }) {
  const router = useRouter();
  const [kind, setKind] = useState("lost");
  const [name, setName] = useState("");
  const [details, setDetails] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const pick = (e) => {
    const f = e.target.files?.[0] || null;
    setMsg("");
    if (f) {
      const c = checkPhoto(f);
      if (c.error) { setMsg(c.error); setFile(null); e.target.value = ""; return; }
    }
    setFile(f);
  };

  async function submit(e) {
    e.preventDefault();
    setMsg("");
    const c = checkPhoto(file);
    if (c.error) return setMsg(c.error);
    setBusy(true);
    const path = photoPathFor(userId, file);
    const { error } = await browserClient().storage.from(PHOTO_BUCKET).upload(path, file, { contentType: file.type });
    if (error) { setBusy(false); return setMsg(error.message); }
    const r = await createFoundItem({ kind, name, details, photoPath: path });
    if (r?.error) { setBusy(false); return setMsg(r.error); }
    router.push(`/dashboard/found/${r.id}`);
  }

  return (
    <form className="form" style={{ maxWidth: 560 }} onSubmit={submit}>
      <div className="field">
        <span className="lab">Did you lose it or find it?</span>
        <div className="filters">
          {Object.entries(FOUND_KINDS).map(([k, label]) => (
            <label key={k} className={"chip" + (kind === k ? " on" : "")} style={{ cursor: "pointer" }}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} style={{ position: "absolute", opacity: 0 }} /> {label}
            </label>
          ))}
        </div>
      </div>
      <div className="field">
        <label htmlFor="fi-photo">Photo <small>(required, JPG, PNG or WebP, up to 3 MB)</small></label>
        <input id="fi-photo" type="file" accept="image/jpeg,image/png,image/webp" required onChange={pick} disabled={busy} />
        {file && <small>{file.name}</small>}
      </div>
      <div className="field">
        <label htmlFor="fi-name">What is it? <small>(2 to 60 characters)</small></label>
        <input id="fi-name" type="text" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Blue water bottle" />
      </div>
      <div className="field">
        <label htmlFor="fi-details">Where and when? <small>(up to 500 characters)</small></label>
        <textarea id="fi-details" required minLength={5} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Near the library entrance, around 2 pm on Monday" style={{ minHeight: 90 }} />
      </div>
      {msg && <p className="form-msg err" role="alert">{msg}</p>}
      <div className="notice-actions">
        <button className="btn" disabled={busy || !file}>{busy ? "Posting…" : "Post item"}</button>
        <Link className="btn-s" href="/dashboard/found">Cancel</Link>
      </div>
    </form>
  );
}

// Shown to the poster on their own post: mark returned (or open again), or delete it with its photo.
export function OwnControls({ item }) {
  const router = useRouter();
  const { msg, pending, act } = useAct();
  return (
    <div className="notice-actions">
      {item.status === "open"
        ? <button className="btn-s" disabled={pending} onClick={() => act(() => setFoundStatus(item.id, "returned"))}><Check size={16} /> Mark as returned</button>
        : <button className="btn-s" disabled={pending} onClick={() => act(() => setFoundStatus(item.id, "open"))}>Show as open again</button>}
      <button className="btn-s clay" disabled={pending} onClick={() => { if (confirm("Delete this post and its photo?")) act(() => deleteFoundItem(item.id), () => router.push("/dashboard/found")); }}><Trash2 size={16} /> Delete</button>
      {msg && <span className="inline-msg" role="alert">{msg}</span>}
    </div>
  );
}
