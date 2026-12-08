// Sorting notifications for the full Notifications page: which tab each one belongs to, and the day groups
// (Today, Yesterday, This week, Earlier). No imports, so the page, the browser and the tests share it.

export const NOTIF_TABS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "notices", label: "Notices" },
  { id: "events", label: "Events" },
  { id: "people", label: "People" },
  { id: "account", label: "Account" },
];

// The tab a notification belongs to, from its kind and, failing that, the page it opens.
export function notifCategory(n) {
  const kind = String(n?.kind || "").toLowerCase();
  const url = String(n?.url || "");
  if (/^(verification|verified|approve|reject|request_changes|role|account)/.test(kind) || url.startsWith("/dashboard/profile") || url.startsWith("/verify")) return "account";
  if (/^(message|mentor|connect|chat)/.test(kind) || /^\/dashboard\/(messages|mentors|connect)/.test(url)) return "people";
  if (/^(event|workshop|club|hackathon|xchange)/.test(kind) || /^\/dashboard\/(events|workshops|clubs|hackathons|xchange|internships|research)/.test(url)) return "events";
  return "notices";   // announcements, exams, circulars, reminders, notes and anything new
}

export function inTab(n, tab) {
  if (tab === "all") return true;
  if (tab === "unread") return !n.read_at;
  return notifCategory(n) === tab;
}

// India time, so "Today" means today on campus.
const TZ = "Asia/Kolkata";
const dayNumber = (t) => Math.floor((new Date(t).getTime() + 5.5 * 3600e3) / 864e5);

export function notifGroup(createdAt, now = Date.now()) {
  const diff = dayNumber(now) - dayNumber(createdAt);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return "This week";
  if (diff < 30) return "This month";
  return "Earlier";
}

// Newest first, in groups: [{ label, list }].
export function groupNotifications(items, now = Date.now()) {
  const groups = [];
  for (const n of items) {
    const label = notifGroup(n.created_at, now);
    if (groups.at(-1)?.label === label) groups.at(-1).list.push(n); else groups.push({ label, list: [n] });
  }
  return groups;
}

export const notifClock = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: TZ });

// Chat messages: every message sent or received makes its own notification ("New message from Asha" /
// "Message sent to Asha"), all opening the same conversation. On the page they are merged into one row per
// conversation, shown once at the time of its latest message (not once per day): who, and how many each way.
const MSG_KINDS = new Set(["message", "message_sent"]);
export const isChatNote = (n) => MSG_KINDS.has(n?.kind);
export function chatPerson(n) {
  const m = /^(?:New message from|Message sent to)\s+(.+)$/i.exec(String(n?.title || "").trim());
  return m ? m[1] : "Someone";
}

// Takes the whole list (newest first), before it is split into day groups. Returns the same list with each conversation's messages replaced by one
// { thread: true, key, name, url, created_at, messages (newest first), unread (ids of unread received ones) } at the
// place of its newest message.
export function mergeChats(list) {
  const out = [];
  const threads = new Map();
  for (const n of list) {
    if (!isChatNote(n)) { out.push(n); continue; }
    const key = n.url || `chat:${chatPerson(n)}`;
    let t = threads.get(key);
    if (!t) {
      t = { thread: true, id: `thread:${key}:${n.id}`, key, name: chatPerson(n), url: n.url, created_at: n.created_at, messages: [], unread: [] };
      threads.set(key, t);
      out.push(t);
    }
    t.messages.push({ id: n.id, sent: n.kind === "message_sent", text: n.body || "", at: n.created_at, read: Boolean(n.read_at) });
    if (n.kind === "message" && !n.read_at) t.unread.push(n.id);
  }
  return out;
}
