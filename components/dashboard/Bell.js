"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, X } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { URGENCY } from "../../lib/dash/meta";
import { markNotificationRead } from "../../app/dashboard/actions";

// The bell: the unread count, a pop-up the moment something new lands, and a tap opens the full
// Notifications page (like an app's activity screen) instead of a small dropdown.
export default function NotificationBell({ userId, initialUnread }) {
  const path = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  const [toast, setToast] = useState(null);
  const [, start] = useTransition();
  const here = path === "/dashboard/notifications";

  // The server's count wins whenever the page is refreshed.
  useEffect(() => { setUnread(initialUnread); }, [initialUnread]);

  useEffect(() => {
    const sb = browserClient();
    const ch = sb.channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
        const n = payload.new;
        if (n.read_at) return; // already read (e.g. a notice of your own): listed, but no count or alert
        setUnread((u) => u + 1);
        setToast(n);
        if (n.urgency > 1) setTimeout(() => setToast((t) => (t && t.id === n.id ? null : t)), 7000);
        if (typeof navigator !== "undefined" && navigator.vibrate && n.urgency <= 1) navigator.vibrate([120, 60, 120]);
      })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [userId]);

  // Reading notifications on the Notifications page lowers the count here at once.
  useEffect(() => {
    const onRead = (e) => setUnread((u) => (e.detail?.all ? 0 : Math.max(0, u - (e.detail?.count || 1))));
    window.addEventListener("cc:notifications-read", onRead);
    return () => window.removeEventListener("cc:notifications-read", onRead);
  }, []);

  const readToast = (n) => {
    if (n.read_at) return;
    setUnread((u) => Math.max(0, u - 1));
    start(() => markNotificationRead(n.id));
  };

  return (
    <div className="bell">
      <Link href="/dashboard/notifications" className={"icon-btn" + (here ? " on" : "")} aria-current={here ? "page" : undefined}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} title="Notifications">
        <Bell size={21} strokeWidth={2} fill={here ? "currentColor" : "none"} />
        {unread > 0 && <span className="bell-count">{unread > 99 ? "99+" : unread}</span>}
      </Link>

      {toast && (
        <div className={"toast" + (toast.urgency <= 1 ? " urgent" : "")} role="alert" style={{ "--c": URGENCY[toast.urgency]?.color }}>
          <span className="toast-tag" style={{ background: URGENCY[toast.urgency]?.color, color: URGENCY[toast.urgency]?.text }}>{URGENCY[toast.urgency]?.label}</span>
          <Link href={toast.url || "/dashboard"} onClick={() => { readToast(toast); setToast(null); }}><b>{toast.title}</b><small>{/^message/.test(toast.kind || "") ? "Tap to open the chat" : toast.body}</small></Link>
          <button className="icon-btn sm" aria-label="Dismiss" onClick={() => setToast(null)}><X size={16} /></button>
        </div>
      )}
    </div>
  );
}
