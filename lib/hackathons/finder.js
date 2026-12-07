// The hackathon finder: reads public hackathon listings and turns them into draft hackathons for an admin to review.
// Sources (each one's robots.txt allows these addresses):
//   Devfolio    https://api.devfolio.co/api/search/hackathons   India's largest; exact registration deadlines
//   Devpost     https://devpost.com/api/hackathons              worldwide; only online ones or ones in India are kept
//   HackerEarth https://www.hackerearth.com/chrome-extension/events/
//   Unstop      https://unstop.com/api/public/opportunity/search-result   (robots.txt: "Allow: /api/public/*")
//   Hack4Hack   https://hack4hack.com/llms.txt (its list of live hackathons) and each hackathon page's schema.org data
// Not read: HackCulture (its list loads from /api/, which its robots.txt forbids), MLH (behind a bot wall), and Devpost's
// own hackathon pages (they refuse automated reading; its listing feed is fine).
// The normalisers are pure functions (no clock or network of their own), so they are tested in tests/hackathons.

const DAY = 864e5;
const UA = "CampusCast-HackathonFinder/1.0 (college notice portal; reads public listings once a day)";
const text = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const iso = (v) => { const t = v ? new Date(v).getTime() : NaN; return Number.isNaN(t) ? null : new Date(t).toISOString(); };
const httpUrl = (v) => { const s = String(v ?? "").trim(); return /^https?:\/\/[^\s]+$/i.test(s) ? s.slice(0, 500) : null; };
const team = (n, fallback) => (Number.isInteger(Number(n)) && Number(n) >= 1 ? Math.min(Number(n), 10) : fallback);

/** Markdown or HTML -> a short plain paragraph. */
export function plainText(s, max = 700) {
  const t = String(s ?? "")
    .replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#*_`>|~]+/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
  const one = text(t, 5000);
  return one.length <= max ? one : `${one.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

const india = (s) => /\bindia\b/i.test(String(s ?? ""));

const IST_FMT = (v) => { const t = v ? new Date(v).getTime() : NaN; return Number.isNaN(t) ? "" : new Date(t + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " "); };
const email = (v) => { const s = String(v ?? "").trim().toLowerCase(); return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) && s.length <= 120 ? s : null; };
const https = (v) => { const s = String(v ?? "").trim(); const u = s.startsWith("//") ? `https:${s}` : s; return /^https:\/\/[^\s]+$/i.test(u) ? u.slice(0, 500) : null; };

/** The listing's own words as plain text, for the AI to read the remaining details from (prizes, fee, eligibility, rules…). */
export function devfolioText(s) {
  const set = s.hackathon_setting || {};
  const lines = [
    `Hackathon: ${text(s.name, 140)}`,
    s.tagline && `Tagline: ${text(s.tagline, 200)}`,
    `Listed on Devfolio: https://${s.slug}.devfolio.co/`,
    set.contact_email && `Contact email: ${set.contact_email}`,
    set.site && `Website: ${set.site}`,
    `Mode: ${s.is_online ? "Online" : `In person${s.location ? ` at ${text(s.location, 200)}` : ""}`}`,
    set.reg_starts_at && `Registration opens: ${IST_FMT(set.reg_starts_at)} (India time)`,
    set.reg_ends_at && `Registration closes: ${IST_FMT(set.reg_ends_at)} (India time)`,
    s.starts_at && `Hackathon starts: ${IST_FMT(s.starts_at)} (India time)`,
    s.ends_at && `Hackathon ends: ${IST_FMT(s.ends_at)} (India time)`,
    s.team_min && `Team size: ${s.team_min} to ${s.team_size || s.team_min}`,
    (s.themes || []).length && `Themes: ${(s.themes || []).map((t) => t?.name ?? t).join(", ")}`,
    "", "About:", String(s.desc || "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").slice(0, 12000),
  ];
  const prizes = (s.prizes || []).filter((p) => p?.name);
  if (prizes.length) lines.push("", "Prizes:", ...prizes.map((p) => `- ${text(p.name, 100)}${p.desc ? `: ${text(p.desc, 400)}` : ""}`));
  const faqs = (s.hackathon_faqs || []).filter((f) => f?.question);
  if (faqs.length) lines.push("", "FAQs:", ...faqs.map((f) => `Q: ${text(f.question, 300)}\nA: ${text(f.answer, 800)}`));
  const sponsors = devfolioSponsors(s);
  if (sponsors.length) lines.push("", `Sponsors: ${sponsors.join(", ")}`);
  return lines.filter((l) => l !== false && l !== undefined && l !== null && l !== 0).join("\n").slice(0, 20000);
}
const devfolioSponsors = (s) => [...new Set((s.sponsor_tiers || []).flatMap((t) => (t?.sponsors || []).map((x) => text(x?.name || x?.company?.name, 80))).filter(Boolean))].slice(0, 20);

// ---------- Devfolio ----------
/** One Devfolio search hit (_source) -> a draft, or null when it should be skipped. */
export function fromDevfolio(s, nowMs = Date.now()) {
  if (!s || s.private || !s.slug) return null;
  const set = s.hackathon_setting || {};
  const deadline = iso(set.reg_ends_at) || iso(s.starts_at);
  if (!deadline || new Date(deadline).getTime() <= nowMs) return null;
  const online = Boolean(s.is_online);
  const where = text(s.location || [s.city, s.state, s.country].filter(Boolean).join(", "), 200);
  if (!online && s.country && !india(s.country)) return null;     // offline and outside India
  const link = `https://${s.slug}.devfolio.co/`;
  const themes = (Array.isArray(s.themes) ? s.themes : []).map((t) => text(t?.name ?? t, 60)).filter(Boolean);
  const min = team(s.team_min, 1);
  return {
    source: "devfolio", source_id: String(s.uuid || s.slug), source_url: link,
    title: text(s.name, 140), tagline: text(s.tagline, 160) || null, description: plainText(s.desc) || null,
    theme: themes[0] || "Open innovation", tracks: themes.slice(0, 20),
    mode: online ? "online" : "offline", location: online ? "Online" : where || null,
    organizer_name: text(s.hosted_by?.name || s.hosted_by, 120) || "Listed on Devfolio",
    registration_opens_at: iso(set.reg_starts_at), deadline, starts_at: iso(s.starts_at), ends_at: iso(s.ends_at),
    team_min: min, team_max: Math.max(team(s.team_size, 4), min),
    prize: null, link: httpUrl(set.external_apply_url) || link, website_url: httpUrl(set.site),
    contact_email: email(set.contact_email),
    finder: {
      text: devfolioText(s), image: https(s.cover_img), sponsors: devfolioSponsors(s),
      // read straight from Devfolio's own data: the AI never changes these
      exact: ["title", "mode", "location", "registration_opens_at", "deadline", "starts_at", "ends_at", "team_min", "team_max", "link",
        ...(set.site ? ["website_url"] : []), ...(email(set.contact_email) ? ["contact_email"] : [])],
    },
  };
}

// ---------- Devpost ----------
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
/**
 * Devpost's "submission_period_dates": "Oct 27 - Dec 22, 2026", "Dec 01, 2026 - Jan 05, 2027", "Dec 1 - 5, 2026".
 * @returns { start, end } as "YYYY-MM-DD", or null
 */
export function devpostDates(s) {
  const m = /^\s*([A-Za-z]{3})[a-z]*\s+(\d{1,2})(?:,\s*(\d{4}))?\s*-\s*(?:([A-Za-z]{3})[a-z]*\s+)?(\d{1,2}),\s*(\d{4})\s*$/.exec(String(s ?? ""));
  if (!m) return null;
  const [, m1, d1, y1, m2, d2, y2] = m;
  const em = MON[(m2 || m1).toLowerCase()], sm = MON[m1.toLowerCase()];
  if (em === undefined || sm === undefined) return null;
  const ey = Number(y2), sy = y1 ? Number(y1) : sm > em ? ey - 1 : ey;
  const pad = (n) => String(n).padStart(2, "0");
  return { start: `${sy}-${pad(sm + 1)}-${pad(d1)}`, end: `${ey}-${pad(em + 1)}-${pad(d2)}` };
}

/** One Devpost listing -> a draft, or null. Devpost gives only dates, so registration is taken to close at 11:59 PM India time
 *  on the last day: earlier than most organisers' real deadline, so the countdown never shows it open when it is not. */
export function fromDevpost(h, nowMs = Date.now()) {
  if (!h || h.invite_only || (h.open_state && h.open_state !== "open") || !h.url) return null;
  const where = text(h.displayed_location?.location, 200);
  const online = /^online$/i.test(where) || h.displayed_location?.icon === "globe";
  if (!online && !india(where)) return null;
  const prize = devpostPrize(h.prize_amount);
  // Devpost lists many very small online events: keep the ones in India, in rupees, or with a real following.
  if (!india(where) && !prize?.startsWith("₹") && !(Number(h.registrations_count) >= MIN_DEVPOST_REGISTRATIONS)) return null;
  const d = devpostDates(h.submission_period_dates);
  if (!d) return null;
  const deadline = new Date(`${d.end}T23:59:00+05:30`).toISOString();
  if (new Date(deadline).getTime() <= nowMs) return null;
  const opens = new Date(`${d.start}T00:00:00+05:30`).toISOString();
  const themes = (h.themes || []).map((t) => text(t?.name, 60)).filter(Boolean);
  const url = httpUrl(h.url);
  return {
    source: "devpost", source_id: String(h.id), source_url: url,
    title: text(h.title, 140), tagline: null, description: null,
    theme: themes[0] || "Open innovation", tracks: themes.slice(0, 20),
    mode: online ? "online" : "offline", location: online ? "Online" : where,
    organizer_name: text(h.organization_name, 120) || "Listed on Devpost",
    registration_opens_at: opens < deadline ? opens : null, deadline, starts_at: null, ends_at: null,
    team_min: 1, team_max: 4,
    prize, link: url, website_url: null,
    finder: { text: null, image: https(h.thumbnail_url), sponsors: [], exact: ["title", "mode", "location", "link", "prize"] },
  };
}

const TZ = { EST: -5, EDT: -4, CST: -6, CDT: -5, MST: -7, MDT: -6, PST: -8, PDT: -7, AKST: -9, HST: -10, GMT: 0, UTC: 0, BST: 1, CET: 1, CEST: 2,
  EET: 2, EEST: 3, IST: 5.5, SGT: 8, HKT: 8, JST: 9, KST: 9, AEST: 10, AEDT: 11, NZDT: 13 };
/** "Deadline: Dec 15, 2026 @ 2:00pm EST" on a Devpost page -> the exact moment (ISO), or null. */
export function devpostDeadline(pageText) {
  const m = /Deadline:?\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})\s*@\s*(\d{1,2}):(\d{2})\s*([ap]m)\s*([A-Z]{2,5})/i.exec(String(pageText ?? ""));
  if (!m) return null;
  const [, mon, d, y, hh, mm, ap, zone] = m;
  const mo = MON[mon.toLowerCase()], off = TZ[zone.toUpperCase()];
  if (mo === undefined || off === undefined) return null;
  let h = Number(hh) % 12; if (ap.toLowerCase() === "pm") h += 12;
  const t = Date.UTC(Number(y), mo, Number(d), h, Number(mm)) - off * 3600e3;
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export const MIN_DEVPOST_REGISTRATIONS = 200;
/** Devpost's prize text ("$<span ...>120,000</span>") -> "$120,000"; null when it is zero or missing. */
export function devpostPrize(html) {
  const s = plainText(html, 60).replace(/^([^\d\s]+)\s+(?=\d)/, "$1");
  return !s || !/[1-9]/.test(s) ? null : s;
}

// ---------- HackerEarth ----------
/** One HackerEarth event -> a draft, or null. Only hackathons; registration stays open until submissions close. */
export function fromHackerEarth(e, nowMs = Date.now()) {
  if (!e || !/\/challenges\/hackathon\//.test(String(e.url)) || !["ONGOING", "UPCOMING"].includes(e.status)) return null;
  const deadline = iso(e.end_utc_tz);
  if (!deadline || new Date(deadline).getTime() <= nowMs) return null;
  const url = httpUrl(e.url);
  const opens = iso(e.start_utc_tz);
  return {
    source: "hackerearth", source_id: url.replace(/\/+$/, "").split("/").pop(), source_url: url,
    title: text(e.title, 140), tagline: null, description: plainText(e.description) || null,
    theme: "Open innovation", tracks: [], mode: "online", location: "Online",
    organizer_name: "Listed on HackerEarth",
    registration_opens_at: opens && opens < deadline ? opens : null, deadline, starts_at: null, ends_at: null,
    team_min: 1, team_max: 4, prize: null, link: url, website_url: null,
    finder: { text: null, image: https(e.cover_image), sponsors: [], exact: ["title", "mode", "location", "deadline", "link"] },
  };
}

// ---------- Unstop ----------
const htmlLines = (s, max = 12000) => String(s ?? "").replace(/<li[^>]*>/gi, "\n- ").replace(/<\/(p|div|li|h\d|tr|ul|ol)>/gi, "\n").replace(/<br\s*\/?>/gi, "\n")
  .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n").slice(0, max);

/** Unstop's prize list -> [{ label, amount (rupees, only when it is cash in INR), note }]. */
export function unstopPrizes(list) {
  return (Array.isArray(list) ? list : []).filter((p) => p?.rank).slice(0, 20).map((p) => ({
    label: text(p.rank, 80),
    amount: p.currencyCode === "INR" && Number(p.cash) > 0 ? Number(p.cash) : null,
    note: [p.currencyCode !== "INR" && Number(p.cash) > 0 ? `${p.currencyCode} ${p.cash}` : null, text(p.others, 150) || null,
      p.pre_placement_opportunity ? "Pre-placement offer" : null, p.certificate ? "Certificate" : null].filter(Boolean).join(" · ") || null,
  }));
}

/** One Unstop hackathon -> a draft, or null. */
export function fromUnstop(x, nowMs = Date.now()) {
  if (!x || x.type !== "hackathons" || x.visibility === "private" || !x.regn_open) return null;
  const r = x.regnRequirements || {};
  const deadline = iso(r.end_regn_dt);
  if (!deadline || new Date(deadline).getTime() <= nowMs) return null;
  const region = ["online", "offline", "hybrid"].includes(x.region) ? x.region : "online";
  const a = x.address_with_country_logo || {};
  const where = text([a.address, a.city, a.state].filter(Boolean).join(", "), 200);
  const link = httpUrl(x.seo_url) || `https://unstop.com/${String(x.public_url || "").replace(/^\/+/, "")}`;
  const min = team(r.min_team_size, 1);
  const fee = x.isPaid ? Number(x.payment_services?.[0]?.amount) : 0;
  const prizes = unstopPrizes(x.prizes);
  const org = text(x.organisation?.name, 120);
  const ends = iso(x.end_date);
  const lines = [`Hackathon: ${text(x.title, 140)}`, org && `Organised by: ${org}`, `Listed on Unstop: ${link}`, `Mode: ${region}${where ? ` (${where})` : ""}`,
    r.start_regn_dt && `Registration opens: ${IST_FMT(r.start_regn_dt)} (India time)`, `Registration closes: ${IST_FMT(deadline)} (India time)`,
    ends && `Ends: ${IST_FMT(ends)} (India time)`, `Team size: ${min} to ${Math.max(team(r.max_team_size, 4), min)}`,
    Number.isFinite(fee) && `Registration fee: ${fee > 0 ? `₹${fee}` : "free"}`,
    prizes.length && ["Prizes:", ...prizes.map((p) => `- ${p.label}${p.amount ? `: ₹${p.amount.toLocaleString("en-IN")}` : ""}${p.note ? ` (${p.note})` : ""}`)].join("\n"),
    "", "About:", htmlLines(x.details)];
  return {
    source: "unstop", source_id: String(x.id), source_url: link,
    title: text(x.title, 140), tagline: null, description: plainText(x.details) || null,
    theme: text(x.workfunction?.[0]?.name, 80) || "Open innovation", tracks: (x.workfunction || []).map((w) => text(w?.name, 60)).filter(Boolean).slice(0, 20),
    mode: region, location: region === "online" ? "Online" : where || null,
    organizer_name: org || "Listed on Unstop",
    registration_opens_at: iso(r.start_regn_dt), deadline, starts_at: null, ends_at: ends && ends >= deadline ? ends : null,
    team_min: min, team_max: Math.max(team(r.max_team_size, 4), min),
    prize: null, link, website_url: null,
    fee_amount: Number.isFinite(fee) && fee >= 0 ? fee : null, prize_breakdown: prizes,
    finder: { text: lines.filter((l) => l !== false && l !== null && l !== undefined && l !== 0).join("\n").slice(0, 20000), image: https(x.logoUrl2), sponsors: [],
      exact: ["title", "mode", "location", "organizer_name", "registration_opens_at", "deadline", "ends_at", "team_min", "team_max", "link",
        ...(Number.isFinite(fee) ? ["fee_amount"] : []), ...(prizes.length ? ["prize_breakdown"] : [])] },
  };
}

// ---------- Hack4Hack ----------
/** "₹1L", "₹3.5L", "₹50K", "₹1,00,000" -> rupees; null for other currencies or unclear text. */
export function rupeesFrom(s) {
  const m = /₹\s?([\d,.]+)\s*(L|lakh|K|Cr)?\b/i.exec(String(s ?? ""));
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  const mult = { l: 1e5, lakh: 1e5, k: 1e3, cr: 1e7 }[String(m[2] || "").toLowerCase()] || 1;
  return Number.isFinite(n) && n > 0 ? Math.round(n * mult) : null;
}

/** Hack4Hack's llms.txt -> [{ name, url, summary }] for its live and upcoming hackathons (not USA-only ones, not pitch or case competitions). */
export function hack4hackList(md) {
  const part = String(md ?? "").split(/^## /m).find((s) => /^Live and upcoming hackathons/i.test(s)) || "";
  return [...part.matchAll(/^- \[([^\]]+)\]\((https:\/\/hack4hack\.com\/hackathons\/[a-z0-9-]+)\):\s*(.+)$/gim)]
    .map(([, name, url, summary]) => ({ name: text(name, 140), url, summary: text(summary, 600) }))
    .filter((h) => !/USA only/i.test(h.summary) && !/pitch competition|case (study )?competition|startup/i.test(`${h.name} ${h.summary.split(";")[0]}`));
}

/** One Hack4Hack hackathon (its listing line, and the schema.org Event on its page) -> a draft, or null. */
export function fromHack4Hack(item, ev, nowMs = Date.now()) {
  if (!item || !ev || ev["@type"] !== "Event") return null;
  const offer = (Array.isArray(ev.offers) ? ev.offers : [ev.offers]).find(Boolean) || {};
  const deadline = iso(offer.validThrough) || iso(ev.startDate);
  if (!deadline || new Date(deadline).getTime() <= nowMs) return null;
  const att = String(ev.eventAttendanceMode || "");
  const mode = /Mixed/i.test(att) ? "hybrid" : /Offline/i.test(att) ? "offline" : "online";
  const loc = ev.location?.["@type"] === "Place" ? text([ev.location.name, ev.location.address?.addressLocality || ev.location.address?.streetAddress].filter(Boolean).join(", "), 200) : "";
  const prizeText = (/(₹|\$)[\d.,]+\s*[LK]?\b[^;]*in prizes/i.exec(item.summary) || [])[0] || null;
  const fee = offer.priceCurrency === "INR" && Number.isFinite(Number(offer.price)) ? Number(offer.price) : null;
  const by = (/ by ([^;]+);/.exec(item.summary) || [])[1];
  const starts = iso(ev.startDate), ends = iso(ev.endDate);
  return {
    source: "hack4hack", source_id: item.url.split("/").pop(), source_url: item.url,
    title: text(ev.name || item.name, 140), tagline: null, description: plainText(ev.description) || null,
    theme: text(item.summary.split(";")[3], 80).split(",")[0] || "Open innovation",
    tracks: text(item.summary.split(";")[3], 300).split(",").map((t) => text(t, 60)).filter(Boolean).slice(0, 20),
    mode, location: mode === "online" ? "Online" : loc || null,
    organizer_name: text(by, 120) || "Listed on Hack4Hack",
    registration_opens_at: iso(offer.validFrom) && iso(offer.validFrom) <= deadline ? iso(offer.validFrom) : null, deadline,
    starts_at: starts, ends_at: ends && starts && ends >= starts ? ends : null,
    team_min: 1, team_max: 4,
    prize: prizeText ? text(prizeText, 200) : null, prize_amount: rupeesFrom(prizeText), fee_amount: fee,
    link: item.url, website_url: null,
    finder: { text: [`Hackathon: ${ev.name}`, `Listed on Hack4Hack: ${item.url}`, `Summary: ${item.summary}`, "", "About:", text(ev.description, 4000)].join("\n"),
      image: https((Array.isArray(ev.image) ? ev.image[0] : ev.image) || ""), sponsors: [],
      exact: ["title", "mode", "location", "registration_opens_at", "deadline", "starts_at", "ends_at", "link", ...(prizeText ? ["prize", "prize_amount"] : []), ...(fee !== null ? ["fee_amount"] : [])] },
  };
}

/** India first (offline in India, then online), then by the deadline. Drops duplicates by name. */
export function rankFound(list) {
  const seen = new Set();
  const key = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return list.filter((h) => h && h.title.length >= 3 && !seen.has(key(h.title)) && seen.add(key(h.title)))
    .sort((a, b) => (india(a.location) ? 0 : 1) - (india(b.location) ? 0 : 1) || a.deadline.localeCompare(b.deadline));
}

// ---------- network ----------
async function getJson(fetchImpl, url, init = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetchImpl(url, { ...init, signal: ctrl.signal, headers: { "user-agent": UA, accept: "application/json", ...(init.headers || {}) } });
    if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}

/**
 * Reads every source. One source failing does not stop the others.
 * @returns { items: draft[], report: { devfolio, devpost, hackerearth: number | "error: ..." } }
 */
async function getText(fetchImpl, url) {
  const res = await fetchImpl(url, { headers: { "user-agent": UA, accept: "text/html,text/plain" }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.text()).slice(0, 2_000_000);
}
/** The schema.org Event in a page's JSON-LD, or null. */
export function hack4hackEvent(html) {
  for (const [, body] of String(html ?? "").matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const d = JSON.parse(body);
      const ev = (Array.isArray(d) ? d : d["@graph"] || [d]).find((x) => x?.["@type"] === "Event");
      if (ev) return ev;
    } catch { /* not JSON */ }
  }
  return null;
}

export async function findHackathons({ fetchImpl = fetch, nowMs = Date.now(), devpostPages = 8, unstopPages = 8 } = {}) {
  const report = {}, items = [];
  const run = async (name, fn) => {
    try { const got = (await fn()).filter(Boolean); items.push(...got); report[name] = got.length; }
    catch (e) { report[name] = `error: ${String(e?.message || e).slice(0, 120)}`; }
  };
  await Promise.all([
    run("devfolio", async () => {
      const d = await getJson(fetchImpl, "https://api.devfolio.co/api/search/hackathons", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "application_open", from: 0, size: 100 }) });
      return (d?.hits?.hits || []).map((x) => fromDevfolio(x._source, nowMs));
    }),
    run("devpost", async () => {
      const out = [];
      for (let page = 1; page <= devpostPages; page++) {
        const d = await getJson(fetchImpl, `https://devpost.com/api/hackathons?status[]=open&order_by=deadline&page=${page}`);
        const list = d?.hackathons || [];
        out.push(...list.map((h) => fromDevpost(h, nowMs)));
        if (list.length === 0 || page * (d?.meta?.per_page || 9) >= (d?.meta?.total_count || 0)) break;
      }
      return out;
    }),
    run("hackerearth", async () => {
      const d = await getJson(fetchImpl, "https://www.hackerearth.com/chrome-extension/events/");
      return (d?.response || []).map((e) => fromHackerEarth(e, nowMs));
    }),
    run("unstop", async () => {
      const out = [];
      for (let page = 1; page <= unstopPages; page++) {
        const d = await getJson(fetchImpl, `https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons&oppstatus=open&per_page=30&page=${page}`);
        out.push(...(d?.data?.data || []).map((x) => fromUnstop(x, nowMs)));
        if (page >= (d?.data?.last_page || 1)) break;
      }
      return out;
    }),
    run("hack4hack", async () => {
      const list = hack4hackList(await getText(fetchImpl, "https://hack4hack.com/llms.txt"));
      const out = [];
      for (const item of list.slice(0, 30)) {                 // one page each, one after another (polite)
        try { out.push(fromHack4Hack(item, hack4hackEvent(await getText(fetchImpl, item.url)), nowMs)); } catch { /* skip that one */ }
      }
      return out;
    }),
  ]);
  return { items: rankFound(items).slice(0, 300), report };
}

// ---------- what students see ----------
/**
 * The one countdown a hackathon card shows: to when registration closes (or opens). After it closes, to when students stop
 * seeing it (24 hours later; it stays in the database). Null when there is nothing to count down to.
 */
export function registrationClock(h, nowMs = Date.now()) {
  if (!h || h.status === "cancelled") return null;
  const t = (v) => { const x = v ? new Date(v).getTime() : NaN; return Number.isNaN(x) ? null : x; };
  const closes = t(h.deadline) ?? t(h.starts_at), opens = t(h.registration_opens_at);
  if (closes === null) return null;
  if (opens !== null && nowMs < opens) return { at: opens, label: "Registration opens in", tone: "upcoming" };
  if (nowMs < closes) return { at: closes, label: "Registration closes in", tone: closes - nowMs < 2 * DAY ? "closing" : "open" };
  if (nowMs < closes + DAY) return { at: closes + DAY, label: "Registration closed · hidden from the list in", tone: "closed" };
  return null;
}

/** Still shown to students: registration closed less than 24 hours ago (or no date yet). The database hides it the same way. */
export const stillListed = (h, nowMs = Date.now()) => {
  const v = h?.deadline || h?.starts_at;
  return !v || new Date(v).getTime() + DAY > nowMs;
};

export const SOURCE_NAMES = { devfolio: "Devfolio", devpost: "Devpost", hackerearth: "HackerEarth", unstop: "Unstop", hack4hack: "Hack4Hack" };

// ---------- completeness ----------
// The hackathon form's details (lib/hackathons/task.js asks the AI for these): 19 fields, plus perks, rules and sponsors.
export const FORM_FIELDS = ["tagline", "description", "location", "venue_address", "starts_at", "ends_at", "registration_opens_at", "deadline", "prize", "prize_breakdown",
  "fee_amount", "eligibility", "tracks", "contact_name", "contact_phone", "contact_email", "website_url", "link", "schedule"];
export const FORM_EXTRAS = ["perks", "rules", "sponsors"];
export const FORM_TOTAL = FORM_FIELDS.length + FORM_EXTRAS.length;      // 22
/** A found hackathon is shown to admins (and may be published) only with at least this many details. */
export const MIN_DETAILS = 10;
const filledValue = (v) => !(v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length));
/** How many of the form's 22 details this hackathon has. */
export function detailCount(h) {
  return FORM_FIELDS.filter((k) => filledValue(h?.[k])).length + FORM_EXTRAS.filter((k) => (h?.details?.[k] || []).length).length;
}
export const enoughDetails = (h) => detailCount(h) >= MIN_DETAILS;

// ---------- trust ----------
// Each listing site's own web addresses. A link anywhere else is shown as a warning, not hidden.
export const SOURCE_HOSTS = { devfolio: ["devfolio.co"], devpost: ["devpost.com"], hackerearth: ["hackerearth.com"], unstop: ["unstop.com"], hack4hack: ["hack4hack.com"] };
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ""; } };
const onHost = (u, hosts) => { const h = hostOf(u); return Boolean(h) && hosts.some((d) => h === d || h.endsWith(`.${d}`)); };

/**
 * What an admin should know before publishing a found hackathon. Pure: works from the draft's own data.
 * @returns [{ key, ok: true | false | null, label }]   ok null = not known
 */
export function trustChecks(h, nowMs = Date.now()) {
  const f = h?.details?.finder || {};
  const hosts = SOURCE_HOSTS[h?.source] || [];
  const exact = new Set(f.exact || []);
  const site = SOURCE_NAMES[h?.source] || "the listing";
  const closes = h?.deadline ? new Date(h.deadline).getTime() : NaN;
  const own = h?.website_url && onHost(h?.link, [hostOf(h.website_url).replace(/^www\./, "")]);
  const checks = [
    { key: "source", ok: onHost(h?.source_url, hosts), label: onHost(h?.source_url, hosts) ? `From the official ${site} listing` : "The listing address is not on the listing site" },
    { key: "deadline", ok: exact.has("deadline") ? true : null,
      label: exact.has("deadline") ? `Registration deadline taken from ${site}` : h?.source === "devpost" ? "Deadline estimated from Devpost's dates (11:59 PM India time on the last day)" : "Deadline not confirmed by the listing" },
    { key: "dates", ok: Number.isFinite(closes) && closes > nowMs && closes < nowMs + 400 * 864e5, label: Number.isFinite(closes) && closes < nowMs + 400 * 864e5 ? "Dates look right" : "The deadline is more than a year away: check it" },
    { key: "organiser", ok: Boolean(h?.organizer_name) && !/^Listed on /.test(h.organizer_name), label: h?.organizer_name && !/^Listed on /.test(h.organizer_name) ? `Organiser named: ${h.organizer_name}` : "Organiser not named on the listing" },
    { key: "link", ok: !h?.link ? false : onHost(h.link, hosts) || own ? true : null,
      label: !h?.link ? "No registration link" : onHost(h.link, hosts) ? `Registration on ${site}` : own ? "Registration on the organiser's own website" : `Registration on another website (${hostOf(h.link)}): open it and check` },
    { key: "page", ok: f.linkOk === true ? true : f.linkOk === false ? false : null,
      label: f.linkOk === true ? "The listing page opens" : f.linkOk === false ? "The listing page did not open" : "Not opened yet (checked when the details are filled)" },
  ];
  if (Number(h?.fee_amount) > 0) checks.push({ key: "fee", ok: null, label: `Paid entry: ₹${Number(h.fee_amount).toLocaleString("en-IN")}. Make sure it is worth recommending` });
  return checks;
}

/** "trusted" when nothing failed and the source, deadline, organiser and link are confirmed; "check" otherwise. */
export function trustLevel(checks) {
  const by = Object.fromEntries(checks.map((c) => [c.key, c.ok]));
  if (checks.some((c) => c.ok === false)) return "check";
  return by.source && by.deadline && by.organiser && by.link && by.dates ? "trusted" : "check";
}
