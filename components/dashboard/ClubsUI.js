"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Pin, PinOff, Plus, Search, Send, Trash2, UserPlus } from "lucide-react";
import { deleteClubUpdate, followClub, pinClubUpdate, postClubUpdate } from "../../app/dashboard/clubs/actions";
import { CLUB_CATEGORIES, categoryLabel, parsePostLink } from "../../lib/clubs/meta";
import { timeAgo } from "../../lib/dash/meta";
import "../../app/dashboard/clubs.css";

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function ClubLogo({ club, size = 56 }) {
  return club.logo ? <img className="club-logo" src={club.logo} alt="" width={size} height={size} style={{ width: size, height: size }} />
    : <span className="club-logo blank" style={{ width: size, height: size, background: club.color, fontSize: size * 0.42 }} aria-hidden="true">{club.name.slice(0, 1)}</span>;
}

export function FollowButton({ clubId, following, big = false }) {
  const router = useRouter();
  const [on, setOn] = useState(following);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const click = () => start(async () => {
    const r = await followClub(clubId, !on);
    if (r?.error) return setMsg(r.error);
    setOn(!on); setMsg(""); router.refresh();
  });
  return (
    <>
      <button type="button" className={(big ? "btn-s " : "btn-s ") + (on ? "" : "clay")} aria-pressed={on} disabled={pending} onClick={click}>
        {on ? <Check size={16} /> : <UserPlus size={16} />} {on ? "Following" : "Follow"}
      </button>
      {msg && <span className="inline-msg" role="alert">{msg}</span>}
    </>
  );
}

// The directory: search, category, Following and Recruiting filters, one card per club.
export function ClubDirectory({ clubs }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const used = useMemo(() => CLUB_CATEGORIES.filter((c) => clubs.some((x) => x.category === c.id)), [clubs]);
  const words = q.trim().toLowerCase();
  const shown = clubs.filter((c) => {
    if (cat === "mine" && !c.following) return false;
    if (cat === "recruiting" && !c.recruiting) return false;
    if (!["all", "mine", "recruiting"].includes(cat) && c.category !== cat) return false;
    return !words || `${c.name} ${c.description || ""} ${categoryLabel(c.category)}`.toLowerCase().includes(words);
  });
  const chip = (id, label, n) => (
    <button type="button" key={id} className={"chip" + (cat === id ? " on" : "")} aria-pressed={cat === id} onClick={() => setCat(id)}>{label}{n != null && <small>{n}</small>}</button>
  );
  return (
    <>
      <div className="club-bar">
        <label className="club-search"><Search size={16} aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${clubs.length} clubs`} aria-label="Search clubs" />
        </label>
      </div>
      <div className="filters" role="group" aria-label="Show">
        {chip("all", "All", clubs.length)}
        {chip("mine", "Following", clubs.filter((c) => c.following).length)}
        {clubs.some((c) => c.recruiting) && chip("recruiting", "Recruiting now", clubs.filter((c) => c.recruiting).length)}
        {used.map((c) => chip(c.id, c.label, clubs.filter((x) => x.category === c.id).length))}
      </div>
      {!shown.length ? <div className="empty"><h2>No clubs here</h2><p>{cat === "mine" ? "You are not following any club yet." : "Try another word or filter."}</p></div> : (
        <div className="club-grid">
          {shown.map((c) => (
            <article key={c.id} className="club-card">
              <Link href={`/dashboard/clubs/${c.slug}`} className="club-card-link">
                <ClubLogo club={c} size={52} />
                <span className="club-card-text">
                  <b>{c.name}</b>
                  <small>{categoryLabel(c.category)} · {plural(c.followers, "follower")}</small>
                </span>
              </Link>
              {c.description && <p>{c.description}</p>}
              <div className="club-card-foot">
                {c.recruiting && <Link className="pill soft" style={{ "--c": "#7fb48a" }} href={`/dashboard/clubs/forms/${c.recruiting}`}>Recruiting now</Link>}
                <FollowButton clubId={c.id} following={c.following} />
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

// An Instagram or LinkedIn post, shown with the site's own embed. The plain link is always there too.
export function PostEmbed({ url }) {
  const p = parsePostLink(url);
  if (!p) return null;
  const name = p.site === "instagram" ? "Instagram" : "LinkedIn";
  return (
    <div className={"club-embed " + p.site}>
      <iframe src={p.embed} title={`${name} post`} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" />
      <a href={p.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Open on {name}</a>
    </div>
  );
}

export function ClubPost({ post, canEdit, showClub, compact }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const run = (fn) => start(async () => { const r = await fn(); if (r?.error) setMsg(r.error); else router.refresh(); });
  return (
    <article className={"club-post" + (post.pinned ? " pinned" : "")}>
      <div className="notice-top">
        {showClub && post.club && <Link className="club-post-club" href={`/dashboard/clubs/${post.club.slug}`}><i className="club-dot" style={{ background: post.club.color }} /> <b>{post.club.name}</b></Link>}
        {post.pinned && <span className="pill soft" style={{ "--c": "#f3b63f" }}>Pinned</span>}
        <span className="inline-msg">{timeAgo(post.created_at)}</span>
      </div>
      {post.body && <p className="club-post-body">{post.body}</p>}
      {post.link_url && <p><a className="link-btn" href={post.link_url} target="_blank" rel="noopener noreferrer">{post.link_url.replace(/^https?:\/\//, "").slice(0, 60)}</a></p>}
      {post.embed_url && (compact
        ? <p><a className="link-btn" href={post.embed_url} target="_blank" rel="noopener noreferrer">{post.embed_url.includes("instagram") ? "See the Instagram post" : "See the LinkedIn post"}</a></p>
        : <PostEmbed url={post.embed_url} />)}
      {canEdit && (
        <div className="notice-actions">
          <button type="button" className="btn-s ghost" disabled={pending} onClick={() => run(() => pinClubUpdate(post.id, !post.pinned))}>{post.pinned ? <PinOff size={14} /> : <Pin size={14} />} {post.pinned ? "Unpin" : "Pin to top"}</button>
          <button type="button" className="btn-s ghost" disabled={pending} onClick={() => { if (confirm("Remove this update?")) run(() => deleteClubUpdate(post.id)); }}><Trash2 size={14} /> Remove</button>
          {msg && <span className="inline-msg" role="alert">{msg}</span>}
        </div>
      )}
    </article>
  );
}

export function PostComposer({ clubId }) {
  const router = useRouter();
  const [v, setV] = useState({ body: "", post: "", link: "" });
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const preview = v.post.trim() ? parsePostLink(v.post) : null;
  const send = (e) => {
    e.preventDefault();
    start(async () => {
      const r = await postClubUpdate(clubId, v);
      if (r?.error) return setMsg({ err: true, text: r.error });
      setV({ body: "", post: "", link: "" }); setMsg({ text: "Posted. Your followers have been told." }); router.refresh();
    });
  };
  return (
    <form className="club-composer" onSubmit={send}>
      <div className="field"><label htmlFor="pc-body">Post an update</label>
        <textarea id="pc-body" value={v.body} maxLength={2000} onChange={(e) => setV({ ...v, body: e.target.value })} placeholder="Orientation on Friday at 4 pm in the seminar hall. Everyone is welcome." style={{ minHeight: 90 }} />
      </div>
      <div className="club-composer-row">
        <div className="field"><label htmlFor="pc-post">Instagram or LinkedIn post (optional)</label>
          <input id="pc-post" type="text" value={v.post} onChange={(e) => setV({ ...v, post: e.target.value })} placeholder="Paste the post's link" />
          <small>{v.post.trim() ? (preview ? `${preview.site === "instagram" ? "Instagram" : "LinkedIn"} post found. It will show inside the update.` : "That is not a post link. Open the post and copy its link (Share, Copy link).") : "On LinkedIn you can also paste the code from Embed this post."}</small>
        </div>
        <div className="field"><label htmlFor="pc-link">Other link (optional)</label>
          <input id="pc-link" type="text" value={v.link} onChange={(e) => setV({ ...v, link: e.target.value })} placeholder="e.g. a form or a drive folder" />
        </div>
      </div>
      <div className="notice-actions" style={{ marginTop: 0 }}>
        <button className="btn small" disabled={pending}><Send size={16} /> {pending ? "Posting..." : "Post"}</button>
        {msg && <span className={"inline-msg" + (msg.err ? " err" : "")} role={msg.err ? "alert" : "status"}>{msg.text}</span>}
      </div>
    </form>
  );
}

export function NewFormLink({ href, children }) {
  return <Link className="btn-s" href={href}><Plus size={16} /> {children}</Link>;
}
