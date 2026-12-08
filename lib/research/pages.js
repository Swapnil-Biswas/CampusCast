// Reads one official programme page (SURGE, IIT Madras SFP, an IISc department's summer internship page…) and decides
// whether a new cycle is open. Pure: it gets the page's HTML and the clock, so it is tested in tests/research.
// Nothing is guessed: a field the page does not state stays empty, and the admin checks the page before publishing.

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const decode = (s) => String(s ?? "").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#8217;|&rsquo;/g, "'").replace(/&#8211;|&ndash;/g, "–").replace(/&#8212;|&mdash;/g, "—").replace(/&#x?[0-9a-f]+;/gi, " ");
const istYear = (t) => new Date(t + 5.5 * 3600e3).getUTCFullYear();
const istMonth = (t) => new Date(t + 5.5 * 3600e3).getUTCMonth() + 1;
const pad = (n) => String(n).padStart(2, "0");

/** The page's readable text, one block per line. Scripts, styles, menus and footers are left out. */
export function pageText(html) {
  return decode(String(html ?? "")
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/td|\/th|\/section|\/article)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " "))
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}

/** The page's own summary (meta description), if it has one. */
export function metaDescription(html) {
  const m = /<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]*content=["']([^"']{20,600})["']/i.exec(String(html ?? ""))
    || /<meta[^>]+content=["']([^"']{20,600})["'][^>]*(?:name|property)=["'](?:og:)?description["']/i.exec(String(html ?? ""));
  return m ? decode(m[1]).replace(/\s+/g, " ").trim() : null;
}

/** Every date written in the text, in the order it appears: [{ at (index), iso (YYYY-MM-DD) }]. */
export function datesIn(s) {
  const t = String(s ?? "");
  const out = [];
  const push = (at, y, m, d) => { y = Number(y); m = Number(m); d = Number(d);
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return;                      // 31 February and the like
    out.push({ at, iso: `${y}-${pad(m)}-${pad(d)}` }); };
  const mon = (w) => MONTHS[String(w).slice(0, 3).toLowerCase()];
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MONTH}\\.?,?\\s*(\\d{4})\\b`, "gi"))) push(m.index, m[3], mon(m[2]), m[1]);
  for (const m of t.matchAll(new RegExp(`\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s*(\\d{4})\\b`, "gi"))) push(m.index, m[3], mon(m[1]), m[2]);
  for (const m of t.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g)) push(m.index, m[3], m[2], m[1]);        // Indian style: day first
  for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) push(m.index, m[1], m[2], m[3]);
  return out.sort((a, b) => a.at - b.at);
}

// Words that come just before the last day to apply.
const CLOSES = /(last\s+date|deadline|apply\s+(by|before)|applications?\s+(will\s+)?close|closing\s+(date|of)|registration\s+(will\s+)?closes?|close[sd]?\s+on|extended\s+(to|till|up\s*to|until)|on\s+or\s+before|submit(ted)?\s+(by|before)|due\s+date)/gi;

/**
 * The last day to apply, as written near "last date", "deadline", "closing of registration"…: the earliest such date that is
 * still ahead (and within a year). Null when the page states none.
 */
export function deadlineIn(text, nowMs = Date.now()) {
  const t = String(text ?? "");
  const today = new Date(nowMs + 5.5 * 3600e3).toISOString().slice(0, 10);
  const yearOn = new Date(nowMs + 5.5 * 3600e3 + 366 * 864e5).toISOString().slice(0, 10);
  const found = [];
  for (const m of t.matchAll(CLOSES)) {
    const after = t.slice(m.index, m.index + m[0].length + 90);
    const first = datesIn(after)[0];
    if (first) found.push(first.iso);
  }
  return found.filter((d) => d >= today && d <= yearOn).sort()[0] || null;
}

const OPEN = /(applications?|registrations?|nominations?)\s+(are\s+|is\s+)?(now\s+)?(open|invited|being\s+accepted)|apply\s+now|registration\s+(is\s+)?(now\s+)?open\b|accepting\s+applications/i;
const CLOSED = /(applications?|registrations?)\s+(are\s+|is\s+|have\s+)?(now\s+)?(closed|ended)|no\s+longer\s+accepting|closed\s+for\s+(this|the)\s+(year|session|cycle)/i;

/** The sentences (or lines) of the text that match a test, up to a length. */
function sentences(text, re, max) {
  const out = [];
  for (const s of String(text ?? "").split(/(?<=[.!?])\s+|\n/)) {
    const one = s.trim();
    if (one.length < 12 || one.length > 400 || !re.test(one) || out.includes(one)) continue;
    if (out.join(" ").length + one.length > max) break;
    out.push(one);
  }
  return out.join(" ") || null;
}

const ELIGIBLE = /eligib|who can apply|open to|students (of|from)|b\.?\s?tech|undergraduate|non-?iit|pre-?final|final year|cgpa|\bcpi\b/i;
const DEGREE_BE = /\bB\.\s?E\b|\bBE\b/;                    // capitals only: "will be borne" is not the degree
export const eligibilityIn = (text) => sentences(text, { test: (s) => ELIGIBLE.test(s) || DEGREE_BE.test(s) }, 700);
/** "Rs. 15,000 per month", as the page writes it. */
export function fundingIn(text) {
  const t = String(text ?? "");
  const m = /(stipend|fellowship|scholarship)[^.\n]{0,80}?((?:₹|rs\.?|inr)\s?[\d,]{3,}(?:\/-)?(?:\s*(?:per|a|\/|p\.?\s?m\.?)\s*(?:month|week|pm)?)?)/i.exec(t)
    || /((?:₹|rs\.?|inr)\s?[\d,]{3,}(?:\/-)?\s*(?:per|a|\/)\s*(?:month|week))/i.exec(t);
  return m ? (m[2] || m[1]).replace(/\s+/g, " ").trim().slice(0, 200) : null;
}
/** What the page says about fees with an amount: "Registration Charges … Rs. 750/- (Non refundable)". Null when it names none. */
export function feesIn(text) {
  const t = String(text ?? "").replace(/\s+/g, " ");
  const out = [];
  for (const m of t.matchAll(/(registration|administrative|application|processing|programme|program|course|project)\s+(charges?|fees?)\b[^.]{0,140}?(rs\.?|inr|₹)\s?[\d,]+(\/-)?(\s*\(non[- ]refundable\))?/gi)) {
    if (!out.includes(m[0])) out.push(m[0]);
    if (out.length === 3) break;
  }
  return out.length ? out.join(". ").slice(0, 600) : null;
}

export function durationIn(text) {
  const m = /(duration|period|for\s+(a|about)|lasts?|internship\s+of|programme\s+of|program\s+of)[^.\n]{0,40}?\b(\d{1,2}(\s*(?:-|to|–)\s*\d{1,2})?\s*(weeks?|months?))\b/i.exec(String(text ?? ""));
  return m ? m[3].replace(/\s+/g, " ").toLowerCase() : null;
}

/** On a page about many things, only the parts around the keyword. Null when the keyword is not on the page. */
export function aroundKeyword(text, keyword, span = 700) {
  if (!keyword) return text;
  const t = String(text ?? ""), k = String(keyword).toLowerCase();
  const low = t.toLowerCase();
  const parts = [];
  for (let i = low.indexOf(k); i !== -1 && parts.length < 8; i = low.indexOf(k, i + k.length)) parts.push(t.slice(Math.max(0, i - span / 2), i + k.length + span));
  return parts.length ? parts.join("\n") : null;
}

/** Summer programmes open early in the year: from October the next year's cycle is the one to look for. */
export const cycleYear = (nowMs = Date.now()) => istYear(nowMs) + (istMonth(nowMs) >= 10 ? 1 : 0);

const SHOWN = (d) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * One programme page -> { status (what the page shows, for the admins' run log), item (a draft) or null }.
 * A draft is made when the page shows an apply-by date still ahead, or says applications are open and names this cycle's year.
 * @param page  { id, name, organiser, url, also_url, keyword, kind } from research_finder_pages
 */
export function readProgramme(html, page, nowMs = Date.now()) {
  const all = pageText(html);
  const text = aroundKeyword(all, page?.keyword);
  if (text === null) return { status: `"${page.keyword}" is not on the page any more`, item: null };
  const deadline = deadlineIn(text, nowMs);
  const year = cycleYear(nowMs);
  const yearsSaid = new Set((text.match(/\b20\d{2}\b/g) || []).map(Number));
  const saysOpen = OPEN.test(text) && (yearsSaid.has(year) || yearsSaid.has(year + 1));
  const saysClosed = CLOSED.test(text);
  if (!deadline && !(saysOpen && !saysClosed)) {
    return { status: saysClosed ? "Applications closed" : `No ${year} cycle open yet`, item: null };
  }
  // "SURGE 2027": the cycle's year when the page names it, else the apply-by date's year.
  const shownYear = yearsSaid.has(year) || !deadline ? year : Number(deadline.slice(0, 4));
  const kept = sentences(text, /eligib|stipend|fellowship|fee|charges|last date|deadline|duration|weeks|months|mentor|faculty|project|research|intern/i, 1500);
  // Any fee the page asks for always goes in, so the admin and students see it (and the trust score weighs it).
  // (Read across lines: fee tables put the words and the amount in different cells.)
  const fees = feesIn(text);
  const description = [metaDescription(html), fees, kept && fees ? kept.replace(fees, "").trim() : kept].filter(Boolean).join("\n").slice(0, 4000) || null;
  return {
    status: deadline ? `Open · apply by ${SHOWN(deadline)}` : "Open (no apply-by date found on the page)",
    item: {
      source: "page", source_id: `page:${page.id}:${shownYear}`, source_url: page.url, page_name: page.name,
      title: `${page.name} ${shownYear}`.slice(0, 160), organiser: page.organiser,
      field: page.kind === "company" ? "Computer science and AI" : "Engineering and science",
      description, mentor_name: null, eligibility: eligibilityIn(text), funding_note: fundingIn(text), duration: durationIn(text),
      deadline, how_to_apply: "Read the official page and apply there. The link is below.", link: page.url,
      posted_at: new Date(nowMs).toISOString(),
    },
  };
}
