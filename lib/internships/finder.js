// The internship finder: reads public internship listings and turns them into draft internships for an admin to review.
// It looks only for TECH and ENGINEERING internships that BMSIT's engineering students (CSE, ISE, AI/ML, AI/DS, CSBS, ECE,
// EEE, Mechanical…) can apply for, in Bengaluru or elsewhere in India, or remote and open worldwide.
//
// Sources (each one's robots.txt and published rules allow these addresses; checked 2026-12-08):
//   Unstop      https://unstop.com/api/public/opportunity/search-result?opportunity=internships   (robots.txt: "Allow: /api/public/*")
//   Greenhouse  https://boards-api.greenhouse.io/v1/boards/{company}/jobs   the companies' own public job boards (no key needed)
//   Lever       https://api.lever.co/v0/postings/{company}?mode=json        the same, for companies on Lever ("may be scraped by third parties")
//   Ashby       https://api.ashbyhq.com/posting-api/job-board/{company}     the same, for companies on Ashby (its public job posting API)
// The companies read are on the admins' list: big tech companies, Y Combinator startups, Indian tech startups and
// mid-sized tech companies. YC's own job site (Work at a Startup) needs a sign-in, so YC startups are read from their own boards.
// Not read, because their robots.txt or terms forbid automated reading or they need a sign-in: Internshala, LinkedIn,
// Naukri, Indeed, Wellfound, Cutshort, Freshersworld, foundit, the AICTE internship portal, Remotive, the PM Internship
// Scheme and Work at a Startup.
// The normalisers are pure functions (no clock or network of their own), so they are tested in tests/internships.
import { plainText } from "../hackathons/finder.js";
import { companyKey, trustScore } from "./trust.js";

const UA = "CampusCast-InternshipFinder/1.0 (college notice portal; reads public listings once a day)";
const text = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const httpsUrl = (v) => { const s = String(v ?? "").trim(); return /^https:\/\/[^\s]+$/i.test(s) ? s.slice(0, 500) : null; };
const ms = (v) => { const t = v === null || v === undefined || v === "" ? NaN : typeof v === "number" ? v : Date.parse(v); return Number.isFinite(t) ? t : null; };
const isoOf = (v) => { const t = ms(v); return t === null ? null : new Date(t).toISOString(); };
/** The India date (YYYY-MM-DD) of a moment. */
export const istDate = (t) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
const decode = (s) => String(s ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

export const INTERN = /\bintern(ship)?s?\b/i;

// ---------- which roles: tech and engineering only ----------
// A role is kept when its title names tech or engineering work, and dropped when it names other work (sales, HR, content…).
const TECH = /\b(software|developer|development engineer|engineer(ing)?|sde|swe|sdet|full[ -]?stack|front[ -]?end|back[ -]?end|web|mobile|android|ios|flutter|react|node(\.?js)?|java|python|golang|rust|devops|sre|site reliability|cloud|infrastructure|platform|data (science|scientist|engineer(ing)?|analyst|analytics|structures)|machine learning|ml|ai|artificial intelligence|deep learning|nlp|computer vision|llm|gen ?ai|research (scientist|engineer)|security|cyber ?security|network engineer(ing)?|computer networks?|embedded|firmware|iot|vlsi|asic|fpga|electronics|electrical|hardware|robotics|automation|mechanical|cad|cae|mechatronics|manufacturing|production|automotive|ev|battery|aerospace|avionics|qa|quality assurance|test(ing)? engineer|blockchain|web3|game develop(er|ment)|compiler|systems|technical|tech)\b/i;
const NOT_TECH = /\b(sales|marketing|growth|hr|human resources?|talent|recruit(ing|er|ment)?|people|content|copy ?writ(ing|er)|social media|seo|ppc|brand|communications?|pr|finance|financial|accounting|account(s|ant)?|legal|counsel|compliance|operations|ops|business development|bd|business analyst|strategy|consult(ing|ant)|customer|support|success|telecall(ing|er)?|campus ambassador|ambassador|graphic|video edit(ing|or)|fashion|interior|teaching|tutor|counsel(l)?or|admin(istration)?|procurement|supply chain|logistics|merchandis(ing|er)|events?|community|partnerships?|investment|capital markets|audit|tax|calling|executive|outreach|campus|motion|creator|architect(ure)?)\b/i;
// "Research Intern" and the like are tech only with a tech word; "Sales Engineer" is not an engineering role for students.
export function isTechRole(title, extra = "") {
  const t = String(title ?? "");
  if (NOT_TECH.test(t)) return false;
  return TECH.test(t) || (TECH.test(String(extra ?? "")) && !NOT_TECH.test(String(extra ?? "")));
}

// Which BMSIT branches a role suits, from its title (and a little of its description). Shown to admins and students.
const BRANCH_RULES = [
  [/\b(machine learning|ml|ai|artificial intelligence|deep learning|nlp|computer vision|llm|gen ?ai|data scien(ce|tist))\b/i, ["AI/ML", "AI/DS", "CSE", "ISE"]],
  [/\b(software|developer|sde|swe|full[ -]?stack|front[ -]?end|back[ -]?end|web|mobile|android|ios|flutter|react|node|java|python|golang|rust|devops|sre|cloud|platform|infrastructure|security|cyber|blockchain|web3|game|compiler|qa|quality assurance|test|sdet|automation)\b/i, ["CSE", "ISE", "AI/ML", "CSBS"]],
  [/\b(data (engineer|analyst|analytics)|analytics|business intelligence|bi)\b/i, ["CSE", "ISE", "CSBS", "AI/DS"]],
  [/\b(embedded|firmware|iot|vlsi|asic|fpga|electronics|hardware|signal|rf|telecom|network)\b/i, ["ECE", "ETE", "EEE"]],
  [/\b(electrical|power|battery|ev|energy)\b/i, ["EEE", "ECE", "Mechanical"]],
  [/\b(robotics|mechatronics|industrial automation|plc|scada)\b/i, ["Mechanical", "ECE", "AI/ML"]],
  [/\b(mechanical|cad|cae|manufacturing|production|automotive|aerospace|avionics|thermal|design engineer)\b/i, ["Mechanical"]],
];
export function branchesFor(title, description = "") {
  const t = String(title ?? "");
  const hit = new Set();
  for (const [re, list] of BRANCH_RULES) if (re.test(t)) list.forEach((b) => hit.add(b));
  if (!hit.size) for (const [re, list] of BRANCH_RULES) if (re.test(String(description ?? "").slice(0, 600))) list.forEach((b) => hit.add(b));
  return hit.size ? [...hit].slice(0, 5) : ["All engineering branches"];
}

// ---------- where: India, or remote and open worldwide ----------
const CITIES = /\b(india|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|delhi|new delhi|gurgaon|gurugram|noida|kolkata|ahmedabad|jaipur|kochi|coimbatore|mysuru|mysore|chandigarh|indore|bhubaneswar|thiruvananthapuram|vadodara|surat|nagpur|lucknow|karnataka|maharashtra|telangana|tamil nadu|haryana|uttar pradesh|west bengal|gujarat|kerala)\b/i;
export const inIndia = (s) => CITIES.test(String(s ?? ""));
export const inBengaluru = (s) => /\b(bengaluru|bangalore|karnataka)\b/i.test(String(s ?? ""));
const REMOTE = /\b(remote|anywhere|worldwide|global|work from home|wfh|distributed)\b/i;
// A remote role tied to one country or region (other than India) is not open to BMSIT students.
const ELSEWHERE = /\b(us|usa|u\.s\.|united states|america|americas|north america|canada|mexico|latam|brazil|uk|united kingdom|england|london|ireland|europe|eu|emea|germany|france|spain|portugal|netherlands|poland|italy|nordics|sweden|denmark|switzerland|israel|australia|new zealand|japan|korea|singapore|philippines|africa|nigeria|kenya|uae|dubai|saudi|apac only|est|pst|cet)\b/i;
export const remoteWorldwide = (s) => REMOTE.test(String(s ?? "")) && !ELSEWHERE.test(String(s ?? ""));
/** "india", "remote" (worldwide) or null (somewhere students cannot work from). */
export const placeOf = (where) => (inIndia(where) ? "india" : remoteWorldwide(where) ? "remote" : null);

/** "Duration: 6 Months" in a listing's own words -> "6 months". */
export function durationIn(s) {
  const m = /(?:internship\s+)?duration\s*[:\-–]?\s*(?:<\/?[a-z]+[^>]*>\s*)*([0-9]{1,2}(?:\s*(?:-|to|–)\s*[0-9]{1,2})?\s*(?:months?|weeks?|days?))/i.exec(decode(s));
  return m ? m[1].replace(/\s+/g, " ").toLowerCase() : null;
}

// ---------- Unstop ----------
/** Unstop writes "2026-12-07 20:28:35 GMT+0530". */
export function unstopTime(v) {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) GMT([+-]\d{2})(\d{2})$/.exec(String(v ?? "").trim());
  return m ? isoOf(`${m[1]}T${m[2]}${m[3]}:${m[4]}`) : isoOf(v);
}

const UNSTOP_MODE = { wfh: "remote", in_office: "onsite", hybrid: "hybrid" };
// Who an Unstop internship is open to. One only for (say) law, medical or MBA students is not for BMSIT.
const FOR_ENGINEERS = /engineering|undergraduate|fresher|everyone/i;

/** One Unstop internship -> a draft, or null when it should be skipped. */
export function fromUnstop(x, nowMs = Date.now()) {
  if (!x || !(x.type === "internships" || x.subtype === "internships") || x.visibility === "private" || !x.regn_open || !x.id) return null;
  const r = x.regnRequirements || {};
  const ends = ms(r.end_regn_dt) ?? ms(x.end_date);
  if (ends === null || ends <= nowMs) return null;
  const eligible = (x.filters || []).filter((f) => f?.type === "eligible").map((f) => text(f.name, 60));
  if (eligible.length && !eligible.some((e) => FOR_ENGINEERS.test(e))) return null;
  // Judged by the role's own title: Unstop's skill tags are often tech words on non-tech roles.
  if (!isTechRole(x.title)) return null;
  const j = x.jobDetail || {};
  const work_mode = UNSTOP_MODE[j.type] || null;
  const cities = [...new Set([...(j.locations || []), ...(x.locations || []).map((l) => l?.city)].map((c) => text(c, 60)).filter(Boolean))];
  const monthly = j.pay_in === "monthly" || !j.pay_in;
  let stipend = null, note = null;
  if (j.paid_unpaid === "unpaid") stipend = 0;
  else if (j.paid_unpaid === "paid" && !j.not_disclosed && monthly && Number(j.min_salary) > 0) {
    stipend = Number(j.min_salary);
    if (Number(j.max_salary) > stipend) note = `₹${stipend.toLocaleString("en-IN")} to ₹${Number(j.max_salary).toLocaleString("en-IN")} a month`;
  } else if (j.paid_unpaid === "paid") note = "Paid (amount not stated)";
  const link = httpsUrl(x.seo_url) || `https://unstop.com/${String(x.public_url || "").replace(/^\/+/, "")}`;
  // The last day to apply. Unstop's "midnight" closing time belongs to the day before.
  const deadline = istDate(ends - 1000);
  return {
    source: "unstop", source_id: String(x.id), source_url: link,
    title: text(x.title, 160), organiser: text(x.organisation?.name, 160),
    description: plainText(x.details, 4000) || null,
    stipend_amount: stipend, stipend_note: note,
    duration: durationIn(x.details),
    work_mode, location: work_mode === "remote" ? (cities.length ? `Remote (${cities.slice(0, 3).join(", ")})` : "Remote") : cities.slice(0, 4).join(", ") || null,
    eligibility: eligible.length ? `Open to: ${eligible.slice(0, 8).join(", ")}` : null,
    deadline, how_to_apply: "Apply on Unstop with the link below.", link,
    posted_at: unstopTime(x.approved_date) || isoOf(x.updated_at),
  };
}

// ---------- Greenhouse ----------
/** Is this job on a company's Greenhouse board worth reading in full? (A tech internship in India or remote worldwide.) */
export const greenhouseWanted = (job) => Boolean(job?.id) && INTERN.test(job.title || "") && isTechRole(job.title) && Boolean(placeOf(text(job.location?.name, 160)));

/** One job from a company's Greenhouse board -> a draft, or null. */
export function fromGreenhouse(job, board, nowMs = Date.now()) {
  if (!greenhouseWanted(job)) return null;
  const where = text(job.location?.name, 160);
  const place = placeOf(where);
  const closes = job.application_deadline ? ms(job.application_deadline) : null;
  if (closes !== null && closes <= nowMs) return null;
  const link = httpsUrl(job.absolute_url);
  const body = decode(job.content);
  // Some companies show their Greenhouse jobs on their own careers site (rubrik.com/...): that is the company's website.
  const own = link && !/(^|\.)greenhouse\.io$/i.test(new URL(link).hostname) ? `https://${new URL(link).hostname}` : null;
  return {
    source: "greenhouse", website: own, source_id: `${board.slug}:${job.id}`, source_url: link,
    title: text(job.title, 160), organiser: text(board.name || job.company_name, 160),
    description: plainText(body, 4000) || null,
    stipend_amount: null, stipend_note: null, duration: durationIn(body),
    work_mode: place === "remote" && !inIndia(where) ? "remote" : /hybrid/i.test(where) ? "hybrid" : REMOTE.test(where) ? "remote" : "onsite",
    location: where || null,
    eligibility: null, deadline: closes !== null ? istDate(closes) : null,
    how_to_apply: "Apply on the company's job board with the link below.", link,
    posted_at: isoOf(job.first_published) || isoOf(job.updated_at),
  };
}

// ---------- Lever ----------
const LEVER_MODE = { onsite: "onsite", "on-site": "onsite", remote: "remote", hybrid: "hybrid" };
/** One posting from a company's Lever board -> a draft, or null. */
export function fromLever(p, board, nowMs = Date.now()) {
  if (!p || !p.id || !INTERN.test(`${p.text || ""} ${p.categories?.commitment || ""}`) || !isTechRole(p.text, p.categories?.team)) return null;
  const where = text((p.categories?.allLocations || []).join(", ") || p.categories?.location, 160);
  const mode = LEVER_MODE[String(p.workplaceType || "").toLowerCase()] || "onsite";
  const india = p.country === "IN" || inIndia(where);
  const worldwide = !india && (mode === "remote" || REMOTE.test(where)) && !p.country && remoteWorldwide(`${where} remote`);
  if (!india && !worldwide) return null;
  const lists = (p.lists || []).map((l) => `${text(l.text, 120)}\n${decode(l.content)}`).join("\n");
  const body = [p.descriptionPlain || decode(p.description), lists, p.additionalPlain || ""].filter(Boolean).join("\n");
  const sal = p.salaryRange || {};
  const monthly = /month/i.test(sal.interval || "");
  const stipend = sal.currency === "INR" && monthly && Number(sal.min) > 0 ? Number(sal.min) : null;
  const link = httpsUrl(p.hostedUrl);
  void nowMs;
  return {
    source: "lever", source_id: `${board.slug}:${p.id}`, source_url: link,
    title: text(p.text, 160), organiser: text(board.name, 160),
    description: plainText(body, 4000) || null,
    stipend_amount: stipend, stipend_note: stipend && Number(sal.max) > stipend ? `₹${stipend.toLocaleString("en-IN")} to ₹${Number(sal.max).toLocaleString("en-IN")} a month` : null,
    duration: durationIn(body), work_mode: worldwide ? "remote" : mode, location: where || (worldwide ? "Remote (worldwide)" : null), eligibility: null, deadline: null,
    how_to_apply: "Apply on the company's job board with the link below.", link: httpsUrl(p.applyUrl) || link,
    posted_at: isoOf(p.createdAt),
  };
}

// ---------- Ashby ----------
const ASHBY_MODE = { onsite: "onsite", "on-site": "onsite", remote: "remote", hybrid: "hybrid" };
/** One job from a company's Ashby board -> a draft, or null. */
export function fromAshby(j, board, nowMs = Date.now()) {
  if (!j || !j.id || j.isListed === false || !(INTERN.test(j.title || "") || /intern/i.test(j.employmentType || "")) || !isTechRole(j.title, j.team || j.department)) return null;
  const countries = [j.address?.postalAddress?.addressCountry, ...(j.secondaryLocations || []).map((l) => l?.address?.postalAddress?.addressCountry)].filter(Boolean).map((c) => text(c, 60));
  const places = [j.location, ...(j.secondaryLocations || []).map((l) => l?.location)].map((x) => text(x, 80)).filter(Boolean);
  const where = text(places.join(", "), 160);
  const india = countries.some((c) => /india/i.test(c)) || inIndia(where);
  const worldwide = !india && j.isRemote === true && !countries.length && remoteWorldwide(`${where || "remote"}`);
  if (!india && !worldwide) return null;
  const mode = worldwide ? "remote" : ASHBY_MODE[String(j.workplaceType || "").toLowerCase()] || (j.isRemote ? "remote" : "onsite");
  const body = j.descriptionPlain || decode(j.descriptionHtml);
  void nowMs;
  return {
    source: "ashby", source_id: `${board.slug}:${j.id}`, source_url: httpsUrl(j.jobUrl),
    title: text(j.title, 160), organiser: text(board.name, 160),
    description: plainText(body, 4000) || null,
    stipend_amount: null, stipend_note: text(j.compensation?.compensationTierSummary, 200) || null,
    duration: durationIn(body), work_mode: mode, location: where || (worldwide ? "Remote (worldwide)" : null), eligibility: null, deadline: null,
    how_to_apply: "Apply on the company's job board with the link below.", link: httpsUrl(j.applyUrl) || httpsUrl(j.jobUrl),
    posted_at: isoOf(j.publishedAt),
  };
}

/** Adds the trust score and its reasons; drops duplicates (same company and role) and keeps the best-scored first. */
export function scoreAll(list, { known = new Set(), nowMs = Date.now() } = {}) {
  const seen = new Set();
  return list.filter(Boolean).filter((it) => it.title.length >= 3 && it.organiser.length >= 2)
    .map((it) => { const t = trustScore(it, { known, nowMs }); return { ...it, trust_score: t.score, trust: { checks: t.checks, flags: t.flags } }; })
    .sort((a, b) => b.trust_score - a.trust_score)
    .filter((it) => { const k = `${companyKey(it.organiser)}|${companyKey(it.title)}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---------- network ----------
async function getJson(fetchImpl, url, timeoutMs = 20000) {
  const res = await fetchImpl(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

export const ATS = ["greenhouse", "lever", "ashby"];
export const BOARD_URL = {
  greenhouse: (slug) => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs`,
  lever: (slug) => `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`,
  ashby: (slug) => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`,
};
export const BOARD_PAGE = {
  greenhouse: (slug) => `https://job-boards.greenhouse.io/${slug}`,
  lever: (slug) => `https://jobs.lever.co/${slug}`,
  ashby: (slug) => `https://jobs.ashbyhq.com/${slug}`,
};

/** One company's board -> drafts. Greenhouse lists jobs without their text, so only the wanted ones are read in full. */
async function readBoard(fetchImpl, b, nowMs) {
  const d = await getJson(fetchImpl, BOARD_URL[b.ats](b.slug), 25000);
  if (b.ats === "lever") return (Array.isArray(d) ? d : []).map((x) => fromLever(x, b, nowMs)).filter(Boolean);
  if (b.ats === "ashby") return (d?.jobs || []).map((x) => fromAshby(x, b, nowMs)).filter(Boolean);
  const out = [];
  for (const job of (d?.jobs || []).filter(greenhouseWanted).slice(0, 15)) {        // one after another (polite)
    let full = job;
    try { full = { ...job, ...(await getJson(fetchImpl, `${BOARD_URL.greenhouse(b.slug)}/${job.id}`, 15000)) }; } catch { /* keep the list's own data */ }
    out.push(fromGreenhouse(full, b, nowMs));
  }
  return out.filter(Boolean);
}

/**
 * Reads every source. One source (or one company's board) failing does not stop the others.
 * @param boards  [{ ats: "greenhouse" | "lever" | "ashby", slug, name }] from internship_finder_boards
 * @returns { items, report: { unstop, greenhouse, lever, ashby: number | "error: ...", failed?: ["Company: ..."] } }
 */
export async function findInternships({ fetchImpl = fetch, nowMs = Date.now(), boards = [], known = new Set(), unstopPages = 25 } = {}) {
  const report = {}, items = [], failed = [];
  const unstop = (async () => {
    try {
      const out = [];
      for (let page = 1; page <= unstopPages; page++) {                  // one page after another (polite)
        const d = await getJson(fetchImpl, `https://unstop.com/api/public/opportunity/search-result?opportunity=internships&oppstatus=open&per_page=30&page=${page}`);
        out.push(...(d?.data?.data || []).map((x) => fromUnstop(x, nowMs)));
        if (page >= (d?.data?.last_page || 1)) break;
      }
      const got = out.filter(Boolean);
      items.push(...got);
      report.unstop = got.length;
    } catch (e) { report.unstop = `error: ${String(e?.message || e).slice(0, 120)}`; }
  })();
  const companies = (async () => {
    const count = Object.fromEntries(ATS.map((a) => [a, 0])), tried = { ...count }, ok = { ...count };
    const list = (Array.isArray(boards) ? boards : []).filter((b) => BOARD_URL[b?.ats] && /^[a-z0-9][a-z0-9-]{0,79}$/.test(b.slug || "")).slice(0, 200);
    const queue = [...list];
    const worker = async () => {
      for (let b = queue.shift(); b; b = queue.shift()) {
        tried[b.ats]++;
        try {
          const got = await readBoard(fetchImpl, b, nowMs);
          items.push(...got);
          count[b.ats] += got.length;
          ok[b.ats]++;
        } catch (e) { failed.push(`${b.name || b.slug}: ${String(e?.message || e).slice(0, 80)}`); }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker()]);   // at most 5 companies at a time
    for (const ats of ATS) if (tried[ats]) report[ats] = ok[ats] ? count[ats] : "error: no board answered";
  })();
  await Promise.all([unstop, companies]);
  if (failed.length) report.failed = failed.slice(0, 20);
  return { items: scoreAll(items, { known, nowMs }).slice(0, 400), report };
}
