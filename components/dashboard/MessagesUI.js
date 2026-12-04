"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { HISTORY_PAGE } from "../../lib/messages/history";
import { ReportBlock } from "./Common";

// The list of conversations, newest first. The open one is marked.
export function ThreadList({ threads, currentId }) {
  return (
    <nav className="chat-list" aria-label="Conversations">
      {threads.map((t) => (
        <Link key={t.thread_id} href={`/dashboard/messages?t=${t.thread_id}`} className={"chat-item" + (t.thread_id === currentId ? " on" : "")}>
          <strong>{t.other_name}</strong>
          <span className="audience">{t.last_body ? t.last_body.slice(0, 60) : "No messages yet"}</span>
          {t.when && <small>{t.when}</small>}
        </Link>
      ))}
    </nav>
  );
}

// One open conversation. New messages arrive live, and the form sends a text message.
export function DirectChat({ threadId, me, otherName, initial }) {
  const [msgs, setMsgs] = useState(initial);
  const [more, setMore] = useState(initial.length >= HISTORY_PAGE);
  const [text, setText] = useState("");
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
    <div className="chat">
      <h2 className="chat-title">{otherName}</h2>
      <div className="chat-log" role="log" aria-live="polite">
        {more && <button type="button" className="btn-s ghost" onClick={loadEarlier}>Load earlier messages</button>}
        {msgs.length === 0 && <p className="audience">Say hello.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={"bubble" + (m.sender_id === me ? " me" : "")}>
            <span>{m.body}</span>
            <small>{new Date(m.created_at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}{m.sender_id !== me && <> · <ReportBlock kind="message" refId={m.id} ownerId={m.sender_id} /></>}</small>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="notice-actions" onSubmit={send} style={{ margin: 0 }}>
        <input type="text" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Write a message" aria-label="Message" />
        <button className="btn-s clay" disabled={pending || !text.trim()}><Send size={14} /> Send</button>
      </form>
      {err && <p className="form-msg err">{err}</p>}
    </div>
  );
}
