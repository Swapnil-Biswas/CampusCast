// Shared by server and client code: club categories, link checks, post embeds, sign-up forms.

export const CLUB_CATEGORIES = [
  { id: "technical", label: "Technical" },
  { id: "society", label: "Professional societies" },
  { id: "cultural", label: "Cultural" },
  { id: "arts", label: "Arts and media" },
  { id: "sports", label: "Sports" },
  { id: "social", label: "Social service" },
  { id: "entrepreneurship", label: "Entrepreneurship" },
  { id: "other", label: "Other" },
];
export const categoryLabel = (id) => CLUB_CATEGORIES.find((c) => c.id === id)?.label || "Other";

export const MEDIA_BUCKET = "club-media";
export function mediaUrl(base, path) {
  if (!path || !base) return null;
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${MEDIA_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

const trimmed = (v, max) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};

// Each link must point at the site it says. Returns { value } or { error }. Missing https:// is added.
const LINKS = {
  instagram_url: { re: /^https:\/\/(www\.)?instagram\.com\/[^\s]+$/i, label: "Instagram", hint: "https://www.instagram.com/yourclub" },
  linkedin_url: { re: /^https:\/\/([a-z]+\.)?linkedin\.com\/[^\s]+$/i, label: "LinkedIn", hint: "https://www.linkedin.com/company/yourclub" },
  whatsapp_url: { re: /^https:\/\/(chat\.whatsapp\.com|wa\.me|whatsapp\.com\/channel)\/[^\s]+$/i, label: "WhatsApp", hint: "https://chat.whatsapp.com/..." },
  website_url: { re: /^https?:\/\/[^\s.]+\.[^\s]+$/i, label: "Website", hint: "https://..." },
};
export function cleanLink(key, raw) {
  let s = String(raw ?? "").trim();
  if (!s) return { value: null };
  if (!/^https?:\/\//i.test(s)) s = "https://" + s.replace(/^\/+/, "");
  if (key !== "website_url") s = s.replace(/^http:\/\//i, "https://");
  const rule = LINKS[key];
  if (!rule.re.test(s) || s.length > 300) return { error: `The ${rule.label} link does not look right. It should look like ${rule.hint}` };
  return { value: s };
}

// "President: Asha Rao" lines -> [{ role, name }]. A line without a colon is just a name.
export function parseTeam(text) {
  return String(text || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 30).map((line) => {
    const i = line.indexOf(":");
    const role = i >= 0 ? line.slice(0, i).trim().slice(0, 60) : "";
    const name = (i >= 0 ? line.slice(i + 1) : line).trim().slice(0, 80);
    return { role, name };
  }).filter((m) => m.name);
}
export const teamText = (team) => (Array.isArray(team) ? team.map((m) => (m.role ? `${m.role}: ${m.name}` : m.name)).join("\n") : "");

// Everything a lead may set on their club's page, cleaned. Returns { row } or { error }.
export function cleanClubPage(input, { isAdmin = false } = {}) {
  const row = {
    description: trimmed(input.description, 200),
    about: trimmed(input.about, 4000),
    join_info: trimmed(input.join_info, 1500),
    meeting_place: trimmed(input.meeting_place, 120),
    meeting_time: trimmed(input.meeting_time, 120),
    faculty_coordinator: trimmed(input.faculty_coordinator, 120),
    faculty_email: trimmed(input.faculty_email, 120),
    contact_email: trimmed(input.contact_email, 120),
    contact_phone: trimmed(input.contact_phone, 20),
    team: parseTeam(input.team),
  };
  const cat = String(input.category || "other");
  if (!CLUB_CATEGORIES.some((c) => c.id === cat)) return { error: "Pick a category from the list." };
  row.category = cat;
  const color = String(input.color || "");
  if (color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return { error: "Pick a colour." };
    row.color = color;
  }
  const founded = String(input.founded ?? "").trim();
  if (founded) {
    const n = Number(founded);
    if (!Number.isInteger(n) || n < 1946 || n > 2100) return { error: "The year it started should be like 2019." };
    row.founded = n;
  } else row.founded = null;
  for (const k of ["contact_email", "faculty_email"]) {
    if (row[k] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row[k])) return { error: `${k === "faculty_email" ? "The faculty email" : "The club email"} does not look right.` };
  }
  if (row.contact_phone && !/^[0-9+() -]{7,20}$/.test(row.contact_phone)) return { error: "The phone number does not look right." };
  for (const k of Object.keys(LINKS)) {
    const r = cleanLink(k, input[k]);
    if (r.error) return { error: r.error };
    row[k] = r.value;
  }
  if (isAdmin && input.name != null) {
    const name = String(input.name).trim();
    if (name.length < 2 || name.length > 80) return { error: "Give the club a name." };
    row.name = name;
  }
  return { row };
}

// ---------- Instagram and LinkedIn posts ----------
// A lead pastes a post's link (or LinkedIn's "Embed this post" code). We keep the link and show it with the site's own
// embed. Nothing is fetched from those sites by CampusCast.
export function parsePostLink(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const src = s.match(/src="([^"]+)"/i)?.[1] || s;   // pasted iframe code
  let u;
  try { u = new URL(src.startsWith("http") ? src : "https://" + src); } catch { return null; }
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "instagram.com") {
    const m = u.pathname.match(/^\/(?:[A-Za-z0-9_.]+\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
    if (!m) return null;
    const kind = m[1] === "reels" ? "reel" : m[1];
    const url = `https://www.instagram.com/${kind}/${m[2]}/`;
    return { site: "instagram", url, embed: `${url}embed/captioned/` };
  }
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    let urn = u.pathname.match(/urn:li:(share|activity|ugcPost):(\d+)/)?.slice(1);
    if (!urn) {
      const act = decodeURIComponent(u.pathname).match(/^\/posts\/[^?#]*?(activity|share|ugcPost)-(\d{10,})/);
      if (act) urn = [act[1], act[2]];
    }
    if (!urn) return null;
    const id = `urn:li:${urn[0]}:${urn[1]}`;
    return { site: "linkedin", url: `https://www.linkedin.com/feed/update/${id}/`, embed: `https://www.linkedin.com/embed/feed/update/${id}` };
  }
  return null;
}

// ---------- sign-up forms ----------
export const QUESTION_TYPES = [
  { id: "short", label: "Short answer" },
  { id: "long", label: "Paragraph" },
  { id: "choice", label: "One of a list" },
  { id: "yesno", label: "Yes or no" },
];

export const STATUS = {
  applied: { label: "Applied", color: "#8ec5d6" },
  shortlisted: { label: "Shortlisted", color: "#f3b63f" },
  selected: { label: "Selected", color: "#7fb48a" },
  rejected: { label: "Not selected", color: "#e8603c" },
  registered: { label: "Registered", color: "#7fb48a" },
  waitlist: { label: "Waiting list", color: "#f3b63f" },
};
export const statusLabel = (s, kind) => (s === "rejected" && kind === "event" ? "Not accepted" : STATUS[s]?.label || s);
export const STATUS_CHOICES = { recruitment: ["applied", "shortlisted", "selected", "rejected"], event: ["registered", "waitlist", "rejected"] };

const slugId = (label, used) => {
  const base = String(label).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24) || "q";
  let id = base, n = 2;
  while (used.has(id)) id = `${base}_${n++}`;
  used.add(id);
  return id;
};

// The editor's questions, checked. Keeps an existing id so earlier answers still line up.
export function cleanQuestions(list) {
  if (!Array.isArray(list)) return { error: "The questions could not be read." };
  if (list.length > 25) return { error: "A form can have at most 25 questions." };
  const used = new Set();
  const out = [];
  for (const q of list) {
    const label = String(q?.label || "").trim().slice(0, 200);
    if (!label) return { error: "Every question needs some words." };
    const type = QUESTION_TYPES.some((t) => t.id === q.type) ? q.type : "short";
    const keep = typeof q.id === "string" && /^[a-z0-9_]{1,30}$/.test(q.id) && !used.has(q.id) ? q.id : null;
    if (keep) used.add(keep);
    const item = { id: keep || slugId(label, used), label, type, required: Boolean(q.required) };
    if (type === "choice") {
      const options = [...new Set((Array.isArray(q.options) ? q.options : String(q.options || "").split(/\r?\n|,/))
        .map((o) => String(o).trim().slice(0, 80)).filter(Boolean))].slice(0, 20);
      if (options.length < 2) return { error: `Give at least two choices for "${label}".` };
      item.options = options;
    }
    out.push(item);
  }
  return { questions: out };
}

// The form settings from the editor. Returns { row } or { error }.
export function cleanForm(input) {
  const title = String(input.title || "").trim();
  if (title.length < 3 || title.length > 140) return { error: "Give the form a title (3 to 140 letters)." };
  const status = ["draft", "open", "closed"].includes(input.status) ? input.status : "open";
  let closes_at = null;
  if (input.closes_at) {
    const d = new Date(input.closes_at);
    if (Number.isNaN(d.getTime())) return { error: "The closing time does not look right." };
    closes_at = d.toISOString();
  }
  let capacity = null;
  if (String(input.capacity ?? "").trim()) {
    capacity = Number(input.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000) return { error: "Places should be a whole number, like 120." };
  }
  const q = cleanQuestions(input.questions || []);
  if (q.error) return { error: q.error };
  return { row: { title, intro: trimmed(input.intro, 3000), status, closes_at, capacity, questions: q.questions } };
}

export function formIsOpen(form, now = Date.now()) {
  return form?.status === "open" && !(form.closes_at && new Date(form.closes_at).getTime() <= now);
}

// A spreadsheet of everyone who signed up. Cells that a spreadsheet would run as a formula are made plain text.
export function entriesCsv(form, entries, kind = form?.kind) {
  const cell = (v) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const qs = form?.questions || [];
  const head = ["Name", "USN", "Branch", "Year", "Email", "Status", "Sent at", ...qs.map((q) => q.label)];
  const rows = entries.map((e) => [e.full_name, e.usn, e.branch, e.year, e.email, statusLabel(e.status, kind),
    new Date(e.created_at).toISOString().replace("T", " ").slice(0, 16), ...qs.map((q) => e.answers?.[q.id] ?? "")]);
  return "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
