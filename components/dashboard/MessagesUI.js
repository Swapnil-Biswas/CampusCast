"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { HISTORY_PAGE } from "../../lib/messages/history";
import { ReportBlock } from "./Common";

const TZ = "Asia/Kolkata";
const initial = (name) => (name || "?").trim().slice(0, 1).toUpperCase();
const clock = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const dayKey = (d) => new Date(d).toLocaleDateString("en-IN", { timeZone: TZ });
const dayLabel = (iso) => {
  const k = dayKey(iso);
  if (k === dayKey(Date.now())) return "Today";
  if (k === dayKey(Date.now() - 864e5)) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
};
// Puts a day heading (Today, Yesterday, or the date) before the first message of each day.
function withDays(msgs) {
  const out = [];
  let last = "";
  for (const m of msgs) {
    const label = dayLabel(m.created_at);
    if (label !== last) { out.push({ day: label }); last = label; }
    out.push(m);
  }
  return out;
}

// The list of conversations, newest first. The open one is marked.
export function ThreadList({ threads, currentId }) {
  return (
    <nav className="dm-list" aria-label="Conversations">
      {threads.map((t) => (
        <Link key={t.thread_id} href={`/dashboard/messages?t=${t.thread_id}`} className={"dm-item" + (t.thread_id === currentId ? " on" : "")} aria-current={t.thread_id === currentId ? "page" : undefined}>
          <span className="dm-avatar" aria-hidden="true">{initial(t.other_name)}</span>
          <span className="dm-text">
            <b>{t.other_name}</b>
            <small>{t.last_body ? t.last_body : "No messages yet"}</small>
          </span>
          {t.when && <time>{t.when}</time>}
        </Link>
      ))}
    </nav>
  );
}

// One open conversation. New messages arrive live, and the form sends a text message.
export function DirectChat({ threadId, me, otherName, initial: first, draft = "" }) {
  const [msgs, setMsgs] = useState(first);
  const [more, setMore] = useState(first.length >= HISTORY_PAGE);
  const [text, setText] = useState(draft);
  const [err, setErr] = useState("");
  const [pending, setPending] = useState(false);
  const end = useRef(null);

  useEffect(() => {
    const sb = browserClient();
    const ch = sb.channel(`dm-${threadId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages", filter: `thread_id=eq.${threadId}` },
      (p) => setMsgs((m) => (m.some((x) => x.id === p.new.id) ? m : [...m, p.new]))).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [threadId]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);

  const loadEarlier = async () => {
    const oldest = msgs[0]?.created_at;
    if (!oldest) return;
    const { data } = await browserClient().from("direct_messages").select("*").eq("thread_id", threadId).lt("created_at", oldest).order("created_at", { ascending: false }).limit(HISTORY_PAGE);
    const older = (data || []).slice().reverse();
    setMsgs((m) => [...older, ...m]);
    setMore(older.length === HISTORY_PAGE);
  };

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim().slice(0, 1000);
    if (!body) return;
    setPending(true); setErr("");
    const { data, error } = await browserClient().from("direct_messages").insert({ thread_id: threadId, sender_id: me, body }).select().single();
    setPending(false);
    if (error) return setErr(error.message || "Your message could not be sent.");
    setText("");
    if (data) setMsgs((m) => (m.some((x) => x.id === data.id) ? m : [...m, data]));
  };

  return (
    <div className="dm">
      <header className="dm-head">
        <span className="dm-avatar" aria-hidden="true">{initial(otherName)}</span>
        <b>{otherName}</b>
      </header>
      <div className="dm-log" role="log" aria-live="polite">
        {more && <button type="button" className="dm-more" onClick={loadEarlier}>Load earlier messages</button>}
        {msgs.length === 0 && <p className="dm-empty">No messages yet. Say hello.</p>}
        {withDays(msgs).map((m) => (m.day ? (
          <p key={`d-${m.day}`} className="dm-day">{m.day}</p>
        ) : (
          <div key={m.id} className={"dm-row" + (m.sender_id === me ? " me" : "")}>
            <div className="dm-bubble">{m.body}</div>
            <small className="dm-time">{clock(m.created_at)}{m.sender_id !== me && <> · <ReportBlock kind="message" refId={m.id} ownerId={m.sender_id} /></>}</small>
          </div>
        )))}
        <div ref={end} />
      </div>
      <form className="dm-compose" onSubmit={send}>
        <input type="text" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Message…" aria-label="Message" />
        <button className="dm-send" aria-label="Send" disabled={pending || !text.trim()}><Send size={18} /></button>
      </form>
      {err && <p className="form-msg err" style={{ margin: "0 12px 12px" }}>{err}</p>}
    </div>
  );
}
