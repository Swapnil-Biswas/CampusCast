"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, BadgeCheck, BellOff, CalendarHeart, CheckCheck, LoaderCircle, Megaphone, MessageCircle } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { URGENCY, timeAgo } from "../../lib/dash/meta";
import { NOTIF_TABS, groupNotifications, inTab, mergeChats, notifCategory, notifClock } from "../../lib/dash/notifications";
import { markAllNotificationsRead, markNotificationRead } from "../../app/dashboard/actions";

export const NOTIF_PAGE = 40;
const COLS = "id, kind, title, body, url, urgency, created_at, read_at";
const LOOK = {
  notices: { Icon: Megaphone, bg: "#fde3d6" },
  events: { Icon: CalendarHeart, bg: "#fff1cc" },
  people: { Icon: MessageCircle, bg: "#e3f1f5" },
  account: { Icon: BadgeCheck, bg: "#e4f0e2" },
};
// Tells the bell in the top bar that notifications were read here, so its count stays right.
const tellBell = (detail) => window.dispatchEvent(new CustomEvent("cc:notifications-read", { detail }));

// The full Notifications page, like an app's activity screen: tabs, day groups, newest first, live updates.
export default function NotificationsInbox({ userId, initial }) {
  const [items, setItems] = useState(initial);
  const [tab, setTab] = useState("all");
  const [more, setMore] = useState(initial.length === NOTIF_PAGE);
  const [loading, setLoading] = useState(false);
  const [, start] = useTransition();

  // New notifications appear at the top while the page is open.
  useEffect(() => {
    const sb = browserClient();
    const ch = sb.channel(`notifications-page:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (p) => setItems((cur) => (cur.some((x) => x.id === p.new.id) ? cur : [p.new, ...cur])))
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [userId]);

  const unread = items.filter((n) => !n.read_at).length;
  const counts = useMemo(() => Object.fromEntries(NOTIF_TABS.map((t) => [t.id, items.filter((n) => inTab(n, t.id)).length])), [items]);
  const shown = items.filter((n) => inTab(n, tab));

  const readOne = (n) => {
    if (n.read_at) return;
    setItems((cur) => cur.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    tellBell({ count: 1 });
    start(() => markNotificationRead(n.id));
  };
  // A conversation row marks all its unread received messages read at once.
  const readThread = (t) => {
    if (!t.unread.length) return;
    const ids = new Set(t.unread);
    setItems((cur) => cur.map((x) => (ids.has(x.id) ? { ...x, read_at: new Date().toISOString() } : x)));
    tellBell({ count: ids.size });
    start(() => Promise.all([...ids].map((id) => markNotificationRead(id))));
  };
  const readAll = () => {
    setItems((cur) => cur.map((x) => ({ ...x, read_at: x.read_at || new Date().toISOString() })));
    tellBell({ all: true });
    start(() => markAllNotificationsRead());
  };
  const loadMore = async () => {
    const last = items.at(-1);
    if (!last) return;
    setLoading(true);
    const { data } = await browserClient().from("notifications").select(COLS).lt("created_at", last.created_at).order("created_at", { ascending: false }).limit(NOTIF_PAGE);
    setItems((cur) => [...cur, ...(data || []).filter((d) => !cur.some((x) => x.id === d.id))]);
    setMore((data || []).length === NOTIF_PAGE);
    setLoading(false);
  };

  return (
    <div className="inbox">
      <div className="inbox-bar">
        <div className="inbox-tabs" role="tablist" aria-label="Show">
          {NOTIF_TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={"chip" + (tab === t.id ? " on" : "")} onClick={() => setTab(t.id)}>
              {t.label}{counts[t.id] > 0 && <small>{counts[t.id]}</small>}
            </button>
          ))}
        </div>
        <button type="button" className="btn-s" onClick={readAll} disabled={!unread}><CheckCheck size={16} /> Mark all read</button>
      </div>

      {!shown.length ? (
        <div className="empty inbox-empty">
          <BellOff size={34} />
          <h2>{tab === "unread" ? "You're all caught up" : "Nothing here yet"}</h2>
          <p>New notices, exam updates, messages and reminders appear here the moment they arrive.</p>
        </div>
      ) : groupNotifications(mergeChats(shown)).map((g) => (
        <section key={g.label} className="inbox-group" aria-label={g.label}>
          <h2>{g.label}</h2>
          <ul>
            {g.list.map((n) => {
              if (n.thread) return <li key={n.id}><ChatRow t={n} onOpen={() => readThread(n)} /></li>;
              const look = LOOK[notifCategory(n)] || LOOK.notices;
              const urg = URGENCY[n.urgency];
              return (
                <li key={n.id}>
                  <Link href={n.url || "/dashboard"} className={"inbox-item" + (n.read_at ? "" : " unread")} onClick={() => readOne(n)}>
                    <span className="inbox-icon" style={{ background: look.bg }}><look.Icon size={20} /></span>
                    <span className="inbox-text">
                      <b>{n.title}</b>
                      {n.body && <small>{n.body}</small>}
                      <em>
                        {timeAgo(n.created_at)} · {notifClock(n.created_at)}
                        {urg && n.urgency <= 1 && <i className="inbox-urg" style={{ background: urg.color, color: urg.text }}>{urg.label}</i>}
                      </em>
                    </span>
                    {!n.read_at && <span className="inbox-dot" aria-label="Unread" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {more && (
        <p className="inbox-more">
          <button type="button" className="btn-s" onClick={loadMore} disabled={loading}>
            {loading ? <><LoaderCircle size={16} className="spin" /> Loading…</> : "Load earlier notifications"}
          </button>
        </p>
      )}
    </div>
  );
}

// One conversation, shown once: who, and how many messages were received and sent (everything loaded on the page).
// The messages themselves are not shown here; they appear only when the chat is opened.
function ChatRow({ t, onOpen }) {
  const sent = t.messages.filter((m) => m.sent).length;
  const got = t.messages.length - sent;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return (
    <Link href={t.url || "/dashboard/messages"} className={"inbox-item inbox-chat" + (t.unread.length ? " unread" : "")} onClick={onOpen}>
      <span className="inbox-icon chat-avatar" aria-hidden="true">{t.name.slice(0, 1).toUpperCase()}</span>
      <span className="inbox-text">
        <b>{t.name}</b>
        <span className="chat-counts">
          {got > 0 && <span className={"chat-count in" + (t.unread.length ? " new" : "")}><ArrowDownLeft size={14} /> {t.unread.length ? `${plural(t.unread.length, "new message")}` : plural(got, "message")} received</span>}
          {sent > 0 && <span className="chat-count out"><ArrowUpRight size={14} /> {plural(sent, "message")} sent</span>}
        </span>
        <em>Last message {timeAgo(t.created_at)} · {notifClock(t.created_at)} · Tap to open the full chat</em>
      </span>
      {t.unread.length > 0 ? <span className="chat-badge" aria-label={`${t.unread.length} unread`}>{t.unread.length}</span> : <span />}
    </Link>
  );
}
