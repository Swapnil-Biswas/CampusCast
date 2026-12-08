// The trust score (0 to 100) of a research opportunity the finder found, with the reasons for it. Pure: it works only
// from the find's own data (and the names CampusCast already knows), so it is tested in tests/research.
//
// Points (they add up to 100):
//   official source 25 · apply link on that site 15 · open to BE/BTech students from other colleges 15 ·
//   named faculty, lab or programme 10 · stipend or fellowship stated 10 · real apply-by date 10 · this cycle 10 ·
//   known institute or company 5
// Red flags take points away. Only finds scoring 60 or above are kept and shown to admins (SHOW_AT).
import { asksFee, chatOnly, emailsIn, hostOf, onHost } from "../internships/trust.js";

const DAY = 864e5;
export const SHOW_AT = 60;

// Top institutes and the science academies: IITs, IISc, IIITs, IISERs, NITs, INSA, IAS, NASI.
const TOP_HOST = /(^|\.)(iit[a-z]{0,4}\.ac\.in|iitbhu\.ac\.in|iisc\.ac\.in|iisc\.ernet\.in|iiit[a-z]{0,6}\.ac\.in|iiitd\.ac\.in|iiser[a-z]{0,10}\.ac\.in|nit[a-z]{1,4}\.ac\.in|insaindia\.res\.in|ias\.ac\.in|nasi\.org\.in|jncasr\.ac\.in|tifr\.res\.in|isical\.ac\.in)$/i;
const ACADEMIC_HOST = /\.(ac\.in|edu\.in|res\.in|gov\.in|nic\.in|edu)$/i;
// Company research labs whose own websites count as official.
export const COMPANY_HOSTS = ["microsoft.com", "research.google", "google.com", "deepmind.google", "adobe.com", "sarvam.ai", "ibm.com", "samsung.com", "sony.com", "nvidia.com", "amazon.science", "amazon.jobs", "meta.com", "qualcomm.com", "intel.com", "tcs.com", "infosys.com"];
const BOARD_HOSTS = { greenhouse: ["greenhouse.io"], lever: ["lever.co"], ashby: ["ashbyhq.com"] };
const BOARD = new Set(Object.keys(BOARD_HOSTS));
const SHORT_LINKS = ["bit.ly", "tinyurl.com", "forms.gle", "goo.gl", "rb.gy", "cutt.ly", "shorturl.at", "t.ly", "is.gd", "tiny.cc", "rebrand.ly", "linktr.ee"];
const PERSONAL_MAIL = ["gmail.com", "yahoo.com", "yahoo.in", "yahoo.co.in", "hotmail.com", "outlook.com", "rediffmail.com", "live.com", "ymail.com", "proton.me", "protonmail.com", "icloud.com"];

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The last two parts of a host (three for .ac.in style): surge.iitk.ac.in -> iitk.ac.in. */
export const siteOf = (h) => { const p = String(h || "").split(".").filter(Boolean); return p.slice(/\.(ac|co|res|gov|edu|org|nic)\.[a-z]{2}$/i.test(h) ? -3 : -2).join("."); };
export const isTopHost = (h) => TOP_HOST.test(String(h || ""));

/** Who the text says can apply: true (BE/BTech or undergraduates from other colleges), false (not BMSIT students), null (not said). */
export function openToUs(s) {
  const t = String(s ?? "");
  if (/\b(only|exclusively)\s+(for\s+)?(iit|iisc|our|institute|internal|registered)\b[^.]{0,40}students|\bph\.?d\.?\s+(students|scholars|candidates)\s+only|only\s+ph\.?d|(not|ineligible)\s+open\s+to\s+(external|other|outside)|external\s+(students|candidates)\s+(are\s+)?not\s+eligible|must\s+have\s+(completed|a)\s+(a\s+)?ph\.?d/i.test(t)) return false;
  // "BE" only in capitals (B.E. or BE), so "will be borne" is not read as the degree.
  if (/\bB\.\s?E\b|\bBE\b/.test(t)) return true;
  if (/\b(b\.?\s?tech|bachelor'?s?|undergraduate|ug\s+students|engineering\s+students|non-?iit|non-?iitk|other\s+(institutes?|colleges|universities)|external\s+(students|candidates)|students\s+(from|of)\s+(any|all|other)|any\s+(recognised|recognized)\s+(institute|college|university)|pre-?final|final\s+year)\b/i.test(t)) return true;
  return null;
}

/** Paid "research internship" sellers and pay-to-publish offers. */
export function soldResearch(s) {
  return /pay\s+to\s+publish|publication\s+(fee|charges?)|(guaranteed|assured)\s+(paper\s+)?(publication|scopus|ieee|springer)|(scopus|ugc[- ]care|ieee)\s+(indexed\s+)?(paper\s+)?publication\s+(guaranteed|assured|support)|get\s+your\s+(research\s+)?paper\s+published|research\s+paper\s+(writing|publishing)\s+(service|assistance|support)|(lor|letter\s+of\s+recommendation)\s+(\+|and|&)\s+certificate\s+for\s+(rs\.?|inr|₹)|(program|programme|internship|course)\s+fee\s+of\s+(rs\.?|inr|₹)|enrol(l)?\s+now\s+for\s+(rs\.?|inr|₹)/i.test(String(s ?? ""));
}

/** A faculty member, lab or research group named in the text. */
export const namesPeople = (s) => /\b(prof\.?|professor|dr\.)\s+[A-Z][a-z]+|\bfaculty\s+(mentor|guide|supervisor|member)s?\b|\b[A-Z][A-Za-z&-]+(\s+[A-Z][A-Za-z&-]+){0,3}\s+([Ll]ab|[Ll]aboratory|[Rr]esearch\s+[Gg]roup|[Rr]esearch\s+[Cc]ent(re|er))\b|\b([Ll]ab|[Ll]aboratory)\s+(of|for)\s+[A-Z]/.test(String(s ?? ""));

/** A stipend or fellowship stated in the text (or the find's funding note). */
export const statesFunding = (s) => /\bstipend\b|\bfellowship\s+(amount|of)\b|(₹|rs\.?|inr)\s?[\d,]+(\/-)?\s*(per|a|\/|p\.?\s?m\b)\s*(month|week)?|\bper\s+month\b|\bpaid\s+(internship|fellowship)\b/i.test(String(s ?? "").replace(/(registration|administrative|application|processing|programme|program|course|project)\s+(charges?|fees?)\b[^.]{0,140}?(rs\.?|inr|₹)\s?[\d,]+/gi, " "));   // a fee amount is not a stipend

/**
 * @param it     { source, source_url, link, organiser, title, description, eligibility, funding_note, mentor_name, how_to_apply,
 *               deadline (YYYY-MM-DD or null), posted_at, page_name (for programme pages) }
 * @param known  a Set of names CampusCast already knows (lower case, letters and digits only)
 * @returns { score, shown: score >= 60, checks: [{ key, ok, points, max, label }], flags: [{ key, points, label }] }
 */
export function researchTrust(it, { known = new Set(), nowMs = Date.now() } = {}) {
  const i = it || {};
  const words = [i.title, i.description, i.eligibility, i.funding_note, i.how_to_apply, i.mentor_name].filter(Boolean).join("\n");
  const board = BOARD.has(i.source);
  const host = hostOf(i.source_url);
  const top = isTopHost(host);
  const company = !board && COMPANY_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  const academic = !top && ACADEMIC_HOST.test(host);
  const checks = [];
  const add = (key, ok, points, max, label) => checks.push({ key, ok, points: ok ? points : 0, max, label });

  // 1. An official source (25; other .ac.in, .res.in or .gov.in sites 18)
  const boardOk = board && onHost(i.source_url, BOARD_HOSTS[i.source]);
  const srcPts = top || company || boardOk ? 25 : academic ? 18 : 0;
  checks.push({ key: "source", ok: srcPts > 0, points: srcPts, max: 25,
    label: top ? `Official page of the institute (${host})` : company ? `The company's own website (${host})` : boardOk ? "Posted by the company on its own job board"
      : academic ? `An academic or government website (${host})` : host ? `Not an official institute or company website (${host}): check it` : "No source address" });

  // 2. The apply link (15): on the same site as the source
  const linkHost = hostOf(i.link);
  const short = SHORT_LINKS.some((d) => linkHost === d || linkHost.endsWith(`.${d}`));
  const sameSite = Boolean(linkHost) && (siteOf(linkHost) === siteOf(host) || (board && onHost(i.link, BOARD_HOSTS[i.source])));
  add("link", Boolean(i.link) && !short && sameSite, 15, 15, !i.link ? "No apply link" : short ? `The apply link is a short link or form (${linkHost}): open it and check`
    : sameSite ? "Apply on the official site itself" : `Apply on another website (${linkHost}): open it and check`);

  // 3. Open to BE/BTech students from other colleges (15)
  const open = openToUs([i.eligibility, i.description].filter(Boolean).join("\n"));
  checks.push({ key: "eligible", ok: open, points: open === true ? 15 : 0, max: 15,
    label: open === true ? "Open to BE/BTech students from other colleges" : open === false ? "Not open to BMSIT students" : "Who can apply is not stated: check it" });

  // 4. A named faculty member, lab or programme (10)
  // A programme page is always a named programme: admins add it to the list by name.
  const programme = i.source === "page" ? i.page_name || i.title : null;
  const named = Boolean(i.mentor_name) || Boolean(programme) || namesPeople(words);
  add("named", named, 10, 10, i.mentor_name ? `Mentor named: ${i.mentor_name}` : programme ? `A named programme: ${programme}` : named ? "Names a faculty member, lab or research group" : "No faculty, lab or programme named");

  // 5. Stipend or fellowship (10)
  const funded = Boolean(i.funding_note) || statesFunding(words);
  add("funding", funded, 10, 10, i.funding_note ? `Funding stated: ${i.funding_note}` : funded ? "A stipend or fellowship is mentioned" : "No stipend or fellowship stated");

  // 6. A real apply-by date (10). A company-board role has none: it closes when it leaves the board (5).
  const dl = i.deadline ? Date.parse(`${i.deadline}T23:59:59+05:30`) : NaN;
  const dlOk = Number.isFinite(dl) && dl > nowMs && dl < nowMs + 366 * DAY;
  checks.push({ key: "deadline", ok: Number.isFinite(dl) ? dlOk : board ? null : false, points: dlOk ? 10 : !Number.isFinite(dl) && board ? 5 : 0, max: 10,
    label: Number.isFinite(dl) ? (dlOk ? "Has a real apply-by date" : "The apply-by date looks wrong: check it")
      : board ? "No apply-by date: the company removes it from its board when it closes" : "No apply-by date: it is deleted after 5 days unless published" });

  // 7. This cycle (10: seen or posted in the last 30 days; 5: 60 days)
  const posted = i.posted_at ? Date.parse(i.posted_at) : NaN;
  const age = Number.isFinite(posted) ? Math.max(0, Math.floor((nowMs - posted) / DAY)) : null;
  checks.push({ key: "recent", ok: age === null ? null : age <= 60, points: age === null ? 0 : age <= 30 ? 10 : age <= 60 ? 5 : 0, max: 10,
    label: age === null ? "Date posted not known" : i.source === "page" ? (age === 0 ? "Seen on the official page today" : `Seen on the official page ${age} day${age === 1 ? "" : "s"} ago`)
      : age === 0 ? "Posted today" : `Posted ${age} day${age === 1 ? "" : "s"} ago` });

  // 8. Known to CampusCast (5)
  const isKnown = known.has(norm(i.organiser));
  add("known", isKnown, 5, 5, isKnown ? `${i.organiser} is on CampusCast's list` : `${i.organiser || "The organiser"} is new to CampusCast: look it up`);

  // Red flags
  const flags = [];
  const mails = emailsIn(words);
  const personal = mails.filter((m) => PERSONAL_MAIL.includes(m.split("@")[1]));
  const fee = asksFee(words) || /(registration|administrative|application)\s+(charges?|fees?)\b[^.]{0,60}(rs\.?|inr|₹)\s?\d/i.test(words);
  const sold = soldResearch(words);
  // Some real IIT programmes charge a registration fee (SURGE asks external students for one): on the institute's own
  // site it is shown, not treated as a scam.
  if (fee && top) flags.push({ key: "fee_official", points: -10, label: "The institute charges a registration or administrative fee: check the amount" });
  else if (fee) flags.push({ key: "fee", points: -40, label: "Asks the student to pay a fee" });
  if (sold) flags.push({ key: "sold", points: -40, label: "Sells research, certificates or paper publication" });
  if (open === false) flags.push({ key: "not_eligible", points: -30, label: "Says BMSIT students cannot apply (only its own students, or PhD only)" });
  if (chatOnly(words)) flags.push({ key: "chat", points: -20, label: "Contact or applying only through WhatsApp or Telegram" });
  if (personal.length) flags.push({ key: "personal_email", points: -15, label: `Uses a personal email address (${personal[0]})` });

  let score = checks.reduce((n, c) => n + c.points, 0) + flags.reduce((n, f) => n + f.points, 0);
  if ((fee && !top) || sold) score = Math.min(score, 30);
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, shown: score >= SHOW_AT, checks, flags };
}

export const researchKey = norm;
