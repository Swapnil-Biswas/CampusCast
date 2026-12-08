// The research opportunities finder: reads official programme pages and companies' own job boards, and turns what it
// finds into draft research posts for an admin to review. Only finds with a trust score of 60 or above are kept.
//
// Sources (checked 2026-12-08; every page's robots.txt is read again before each daily visit, and a page it forbids is left alone):
//   Programme pages  the admins' list in research_finder_pages: IIT Kanpur's SURGE, IIT Madras's Summer Fellowship, IIT Roorkee's
//                    SPARK, IISc departments' summer internships, the science academies' summer research fellowship, Adobe
//                    Research and Microsoft Research India. Read once a day, one page at a time per site.
//   Greenhouse, Lever, Ashby  the companies' own public job boards (the internship finder's company list), for research
//                    intern roles in India or remote worldwide.
// Not read: Google's careers search (its robots.txt forbids it), Microsoft's careers API (it refused automated requests),
// IIT Gandhinagar's SRIP site (it shows a bot check), the science academies' application portal (needs a sign-in),
// Internshala, LinkedIn and the other sites the internship finder does not read.
import { inIndia, placeOf, remoteWorldwide } from "../internships/finder.js";
import { readProgramme, eligibilityIn, fundingIn, durationIn } from "./pages.js";
import { researchTrust, researchKey, SHOW_AT } from "./trust.js";
import { robotsFor } from "./robots.js";

export const UA = "CampusCast-ResearchFinder/1.0 (college notice portal; reads official programme pages once a day)";
const text = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const httpsUrl = (v) => { const s = String(v ?? "").trim(); return /^https:\/\/[^\s]+$/i.test(s) ? s.slice(0, 500) : null; };
const isoOf = (v) => { const t = v === null || v === undefined || v === "" ? NaN : typeof v === "number" ? v : Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const decode = (s) => String(s ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const plain = (s, max = 4000) => text(decode(s).replace(/<(br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " "), max);

// ---------- which company roles: research internships for students ----------
const RESEARCH = /\b(research|researcher|scientist|applied scientist|ai resident|residency)\b/i;
const FOR_STUDENTS = /\b(intern(ship)?s?|student|fellow(ship)?|resident|residency|trainee|apprentice)\b/i;
const NOT_FOR_US = /\b(ph\.?\s?d|doctoral|post-?doc(toral)?|senior|sr\.?|staff|principal|lead|manager|director|head|economist|policy|legal|marketing|sales|recruit(er|ing)?|mba)\b/i;
/** A research role a BE/BTech student can hold: "Research Intern", "Applied Scientist Intern", "AI Resident"… Not PhD-only or senior ones. */
export const isResearchRole = (title) => { const t = String(title ?? ""); return RESEARCH.test(t) && FOR_STUDENTS.test(t) && !NOT_FOR_US.test(t); };

const FIELDS = [
  [/\b(machine learning|ml|ai|artificial intelligence|deep learning|nlp|natural language|computer vision|vision|speech|llm|gen ?ai|reinforcement|data scien)/i, "Machine learning and AI"],
  [/\b(systems|distributed|database|security|cryptograph|network|compiler|operating system|cloud)/i, "Computer systems"],
  [/\b(vlsi|embedded|hardware|circuit|signal|wireless|robotics|semiconductor|photonics)/i, "Electronics and hardware"],
  [/\b(hci|human-computer|interaction|design research|user research)/i, "Human-computer interaction"],
];
/** The research field shown to students, from the role's title (and a little of its description). */
export function fieldFor(title, description = "") {
  for (const [re, f] of FIELDS) if (re.test(String(title ?? ""))) return f;
  for (const [re, f] of FIELDS) if (re.test(String(description ?? "").slice(0, 800))) return f;
  return "Computer science";
}

function roleItem({ source, board, id, title, where, body, link, applyLink, posted, funding }) {
  return {
    source, source_id: `${board.slug}:${id}`, source_url: link,
    title: text(title, 160), organiser: text(board.name, 160), field: fieldFor(title, body),
    description: [where ? `Where: ${where}` : null, body].filter(Boolean).join("\n").slice(0, 4000) || null, mentor_name: null, eligibility: eligibilityIn(body), funding_note: funding || fundingIn(body),
    duration: durationIn(body), deadline: null, how_to_apply: "Apply on the company's job board with the link below.",
    link: applyLink || link, posted_at: posted,
  };
}

/** One job from a company's Greenhouse board -> a find, or null. */
export const greenhouseWanted = (job) => Boolean(job?.id) && isResearchRole(job.title) && Boolean(placeOf(text(job.location?.name, 160)));
export function researchFromGreenhouse(job, board) {
  if (!greenhouseWanted(job)) return null;
  const link = httpsUrl(job.absolute_url);
  return roleItem({ source: "greenhouse", board, id: job.id, title: job.title, where: text(job.location?.name, 160), body: plain(job.content),
    link, posted: isoOf(job.first_published) || isoOf(job.updated_at) });
}

/** One posting from a company's Lever board -> a find, or null. */
export function researchFromLever(p, board) {
  if (!p?.id || !isResearchRole(p.text)) return null;
  const where = text((p.categories?.allLocations || []).join(", ") || p.categories?.location, 160);
  const india = p.country === "IN" || inIndia(where);
  const worldwide = !india && /remote/i.test(`${p.workplaceType} ${where}`) && !p.country && remoteWorldwide(`${where} remote`);
  if (!india && !worldwide) return null;
  const lists = (p.lists || []).map((l) => `${text(l.text, 120)}\n${plain(l.content)}`).join("\n");
  const body = text([p.descriptionPlain || plain(p.description), lists, p.additionalPlain || ""].filter(Boolean).join("\n"), 4000);
  return roleItem({ source: "lever", board, id: p.id, title: p.text, where: where || "Remote (worldwide)", body, link: httpsUrl(p.hostedUrl), applyLink: httpsUrl(p.applyUrl), posted: isoOf(p.createdAt) });
}

/** One job from a company's Ashby board -> a find, or null. */
export function researchFromAshby(j, board) {
  if (!j?.id || j.isListed === false || !isResearchRole(j.title)) return null;
  const countries = [j.address?.postalAddress?.addressCountry, ...(j.secondaryLocations || []).map((l) => l?.address?.postalAddress?.addressCountry)].filter(Boolean);
  const where = text([j.location, ...(j.secondaryLocations || []).map((l) => l?.location)].filter(Boolean).join(", "), 160);
  const india = countries.some((c) => /india/i.test(c)) || inIndia(where);
  const worldwide = !india && j.isRemote === true && !countries.length && remoteWorldwide(where || "remote");
  if (!india && !worldwide) return null;
  return roleItem({ source: "ashby", board, id: j.id, title: j.title, where: where || "Remote (worldwide)", body: text(j.descriptionPlain || plain(j.descriptionHtml), 4000),
    link: httpsUrl(j.jobUrl), applyLink: httpsUrl(j.applyUrl), posted: isoOf(j.publishedAt), funding: text(j.compensation?.compensationTierSummary, 200) || null });
}

/** Adds the trust score and its reasons, keeps the best-scored first and drops duplicates (same organiser and title). */
export function scoreAll(list, { known = new Set(), nowMs = Date.now() } = {}) {
  const seen = new Set();
  return list.filter(Boolean).filter((it) => it.title.length >= 3 && String(it.organiser || "").length >= 2)
    .map((it) => { const t = researchTrust(it, { known, nowMs }); return { ...it, trust_score: t.score, trust: { checks: t.checks, flags: t.flags } }; })
    .sort((a, b) => b.trust_score - a.trust_score)
    .filter((it) => { const k = `${researchKey(it.organiser)}|${researchKey(it.title)}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---------- network ----------
async function get(fetchImpl, url, accept, timeoutMs = 20000) {
  const res = await fetchImpl(url, { headers: { "user-agent": UA, accept }, signal: AbortSignal.timeout(timeoutMs), redirect: "follow" });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  return res;
}
const BOARD_URL = {
  greenhouse: (s) => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(s)}/jobs`,
  lever: (s) => `https://api.lever.co/v0/postings/${encodeURIComponent(s)}?mode=json`,
  ashby: (s) => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(s)}?includeCompensation=true`,
};
const BOT_CHECK = /<title>\s*just a moment|cf-browser-verification|challenge-platform|captcha/i;

/** One page's HTML, after its site's robots.txt allows it. Returns { html } or { status } saying why it was not read. */
async function fetchPage(fetchImpl, url, robots) {
  let u;
  try { u = new URL(url); } catch { return { status: "Not a valid address" }; }
  const check = await robotsFor(fetchImpl, u.origin, UA, robots);
  if (check === null) return { status: "Could not reach the site" };
  if (!check(u)) return { status: "Its robots.txt does not allow reading this page" };
  try {
    const res = await get(fetchImpl, url, "text/html,application/xhtml+xml", 20000);
    if (!/html|text\/plain/i.test(res.headers.get("content-type") || "text/html")) return { status: "Not a web page (a PDF or file): check it by hand" };
    const html = (await res.text()).slice(0, 3_000_000);
    if (BOT_CHECK.test(html.slice(0, 20000))) return { status: "Shows a bot check, so it is not read" };
    return { html };
  } catch (e) { return { status: `Could not read it (${String(e?.message || e).slice(0, 60)})` }; }
}

/** One programme (its page, and its second page when it has one), robots.txt first. Returns { status, item }. */
export async function readPage(fetchImpl, page, nowMs, robots) {
  const main = await fetchPage(fetchImpl, page.url, robots);
  if (!main.html) return { status: main.status, item: null };
  // The second page adds to the first (SURGE: who can apply on the home page, dates on another). If it fails, the first is enough.
  const also = page.also_url ? await fetchPage(fetchImpl, page.also_url, robots) : null;
  return readProgramme(also?.html ? `${main.html}\n${also.html}` : main.html, page, nowMs);
}

async function readBoard(fetchImpl, b) {
  const d = await (await get(fetchImpl, BOARD_URL[b.ats](b.slug), "application/json", 25000)).json();
  if (b.ats === "lever") return (Array.isArray(d) ? d : []).map((x) => researchFromLever(x, b)).filter(Boolean);
  if (b.ats === "ashby") return (d?.jobs || []).map((x) => researchFromAshby(x, b)).filter(Boolean);
  const out = [];
  for (const job of (d?.jobs || []).filter(greenhouseWanted).slice(0, 10)) {            // one after another (polite)
    let full = job;
    try { full = { ...job, ...(await (await get(fetchImpl, `${BOARD_URL.greenhouse(b.slug)}/${job.id}`, "application/json", 15000)).json()) }; } catch { /* keep the list's own data */ }
    out.push(researchFromGreenhouse(full, b));
  }
  return out.filter(Boolean);
}

async function pool(list, size, fn) {
  const queue = [...list];
  await Promise.all(Array.from({ length: size }, async () => { for (let x = queue.shift(); x; x = queue.shift()) await fn(x); }));
}

/**
 * Reads every source. One page or board failing does not stop the others.
 * @param pages   [{ id, name, organiser, url, also_url, keyword, kind }]   @param boards [{ ats, slug, name }]
 * @returns { items: finds scoring 60 or above, report: { pages, page_status: [{ id, name, status }], greenhouse, lever, ashby, below_cutoff, failed? } }
 */
export async function findResearch({ fetchImpl = fetch, nowMs = Date.now(), pages = [], boards = [], known = new Set() } = {}) {
  const items = [], report = {}, failed = [], robots = new Map();
  const pageStatus = [];
  // Pages on the same site are read one after another; different sites at the same time.
  const bySite = new Map();
  for (const p of (Array.isArray(pages) ? pages : []).slice(0, 100)) { let o = ""; try { o = new URL(p.url).origin; } catch { /* reported below */ } bySite.set(o, [...(bySite.get(o) || []), p]); }
  const readPages = pool([...bySite.values()], 4, async (group) => {
    for (const p of group) {
      const r = await readPage(fetchImpl, p, nowMs, robots);
      pageStatus.push({ id: p.id, name: p.name, status: r.status });
      if (r.item) items.push(r.item);
    }
  });
  const count = { greenhouse: 0, lever: 0, ashby: 0 }, tried = { ...count }, ok = { ...count };
  const list = (Array.isArray(boards) ? boards : []).filter((b) => BOARD_URL[b?.ats] && /^[a-z0-9][a-z0-9-]{0,79}$/.test(b.slug || "")).slice(0, 200);
  const readBoards = pool(list, 5, async (b) => {
    tried[b.ats]++;
    try { const got = await readBoard(fetchImpl, b); items.push(...got); count[b.ats] += got.length; ok[b.ats]++; }
    catch (e) { failed.push(`${b.name || b.slug}: ${String(e?.message || e).slice(0, 60)}`); }
  });
  await Promise.all([readPages, readBoards]);
  const scored = scoreAll(items, { known, nowMs });
  const kept = scored.filter((x) => x.trust_score >= SHOW_AT);
  report.pages = pageStatus.filter((s) => /^Open/.test(s.status)).length;
  report.page_status = pageStatus.sort((a, b) => a.id - b.id);
  for (const ats of Object.keys(count)) if (tried[ats]) report[ats] = ok[ats] ? count[ats] : "error: no board answered";
  report.below_cutoff = scored.length - kept.length;
  if (failed.length) report.failed = failed.slice(0, 20);
  return { items: kept.slice(0, 300).map(({ page_name, ...x }) => x), report };   // eslint-disable-line no-unused-vars
}
