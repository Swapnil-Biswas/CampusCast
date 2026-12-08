// The trust score (0 to 100) of an internship the finder found, with the reasons for it. Pure: it works only from the
// internship's own data (and the list of companies CampusCast already knows), so it is tested in tests/internships.
//
// Points (they add up to 100):
//   where it came from 25 · known company 15 · apply link on a trusted site 15 · company and contact match 10 ·
//   stipend stated 10 · posted recently 10 · duration stated 5 · deadline real 5 · proper description 5
// Red flags take points away: a fee asked from the student (-40, and the score cannot go above 30), contact only by
// WhatsApp or Telegram (-20), a personal email address (-15), too-good-to-be-true promises (-15).

const DAY = 864e5;
export const TRUSTED_AT = 75;      // 75 and above: "Looks trusted"
export const CHECK_AT = 50;        // 50 to 74: "Check before publishing"; under 50: "Low trust"

// The listing sites' own addresses, and the hosts a company's job board lives on.
export const SOURCE_HOSTS = {
  unstop: ["unstop.com"],
  greenhouse: ["greenhouse.io"],
  lever: ["lever.co"],
  ashby: ["ashbyhq.com"],
};
export const SOURCE_LABEL = { unstop: "Unstop", greenhouse: "the company's Greenhouse job board", lever: "the company's Lever job board", ashby: "the company's Ashby job board" };
const COMPANY_BOARDS = new Set(["greenhouse", "lever", "ashby"]);

const SHORT_LINKS = ["bit.ly", "tinyurl.com", "forms.gle", "goo.gl", "rb.gy", "cutt.ly", "shorturl.at", "t.ly", "is.gd", "tiny.cc", "rebrand.ly", "linktr.ee"];
const PERSONAL_MAIL = ["gmail.com", "yahoo.com", "yahoo.in", "yahoo.co.in", "hotmail.com", "outlook.com", "rediffmail.com", "live.com", "ymail.com", "proton.me", "protonmail.com", "icloud.com", "aol.com"];

export const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
export const onHost = (u, hosts) => { const h = hostOf(u); return Boolean(h) && hosts.some((d) => h === d || h.endsWith(`.${d}`)); };
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Email addresses written in the text. */
export function emailsIn(s) {
  return [...new Set((String(s ?? "").match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || []).map((e) => e.toLowerCase()))].slice(0, 10);
}

/** A fee asked from the student: "registration fee of ₹499", "pay ₹999 to confirm", "refundable security deposit". Not "no fee". */
export function asksFee(s) {
  const t = String(s ?? "").toLowerCase();
  const re = /(registration|application|joining|training|enrol?ment|processing|onboarding|certificate|security|course|kit)\s+(fee|fees|charge|charges|deposit)|refundable\s+(amount|deposit)|pay\s+(rs\.?|inr|₹)\s?\d|(fee|charges?)\s+of\s+(rs\.?|inr|₹)\s?\d|₹\s?\d[\d,]*\s*(\/-\s*)?(registration|joining|training|processing)\s+(fee|charge)/g;
  for (const m of t.matchAll(re)) {
    const before = t.slice(Math.max(0, m.index - 25), m.index);
    if (/\b(no|zero|without|free of|not charge|never ask|doesn't charge|does not charge|nil)\b[^.]*$/.test(before)) continue;
    return true;
  }
  return false;
}

/** Contact or applying only through WhatsApp or Telegram. */
export const chatOnly = (s) => /wa\.me\/|chat\.whatsapp\.com|t\.me\/|\b(apply|contact|message|text|ping|dm|reach out to|reach)\s+(us\s+|me\s+|the hr\s+|hr\s+)?(on|via|through|at|over)\s+(whats\s?app|telegram)|(whats\s?app|telegram)\s*(no\.?|number)?\s*[:\-]?\s*\+?\d[\d\s-]{8,}|(whats\s?app|telegram)\s+(only|to apply|for applying)/i.test(String(s ?? ""));

/** Too good to be true. */
export function tooGood(s, stipend) {
  if (Number(stipend) > 150000) return true;                                 // over ₹1.5 lakh a month for an intern
  return /guarantee(d)?\s+(job|placement|ppo|offer)|100\s?%\s+(job|placement)|no interview|without (any )?interview|earn\s+(up to\s+)?(rs\.?|inr|₹)\s?[\d,]+\s*(per|a|\/)\s*(day|week)|daily (payout|earning)|work from home and earn|no (skills|experience) (required|needed)[^.]*earn/i.test(String(s ?? ""));
}

/**
 * @param it      the internship: { source, source_url, link, organiser, description, eligibility, how_to_apply, stipend_amount,
 *                duration, deadline (YYYY-MM-DD or null), posted_at, website }
 * @param known   a Set of company names CampusCast already knows (lower case, letters and digits only)
 * @returns { score, level: "trusted" | "check" | "low", checks: [{ key, ok, points, max, label }], flags: [{ key, points, label }] }
 */
export function trustScore(it, { known = new Set(), nowMs = Date.now() } = {}) {
  const i = it || {};
  const words = [i.title, i.description, i.eligibility, i.how_to_apply, i.stipend_note].filter(Boolean).join("\n");
  const board = COMPANY_BOARDS.has(i.source);
  const hosts = SOURCE_HOSTS[i.source] || [];
  const site = SOURCE_LABEL[i.source] || "the listing site";
  const checks = [];
  const add = (key, ok, points, max, label) => checks.push({ key, ok, points: ok ? points : 0, max, label });

  // 1. Where it came from (25)
  const companyHost = hostOf(i.website);
  // A company board may show its jobs on the company's own careers site: that counts as the company's own listing.
  const fromSource = onHost(i.source_url, hosts) || (board && Boolean(companyHost) && onHost(i.source_url, [companyHost]));
  add("source", fromSource, board ? 25 : 15, 25,
    !fromSource ? "The listing address is not on the listing site" : board ? `Posted by the company on ${site}` : "From Unstop's public listing");

  // 2. A known company (15)
  const isKnown = known.has(norm(i.organiser));
  add("company", isKnown, 15, 15, isKnown ? `${i.organiser} is a company CampusCast already knows` : `${i.organiser || "The company"} is new to CampusCast: look it up`);

  // 3. The apply link (15)
  const linkHost = hostOf(i.link);
  const short = SHORT_LINKS.some((d) => linkHost === d || linkHost.endsWith(`.${d}`));
  const linkOk = Boolean(i.link) && !short && (onHost(i.link, hosts) || (Boolean(companyHost) && onHost(i.link, [companyHost])));
  add("link", linkOk, 15, 15, !i.link ? "No apply link" : short ? `The apply link is a short link or form (${linkHost}): open it and check`
    : linkOk ? (onHost(i.link, hosts) ? `Apply on ${board ? "the company's own job board" : "Unstop"}` : "Apply on the company's own website")
      : `Apply on another website (${linkHost}): open it and check`);

  // 4. The company and its contact match (10)
  const mails = emailsIn(words);
  const personal = mails.filter((m) => PERSONAL_MAIL.includes(m.split("@")[1]));
  const company = mails.filter((m) => !personal.includes(m));
  const matching = companyHost ? company.filter((m) => onHost(`https://${m.split("@")[1]}`, [companyHost])) : [];
  if (board) add("contact", true, 10, 10, "The company posted it itself, on its own job board");
  else if (matching.length) add("contact", true, 10, 10, `Contact email ${matching[0]} matches the company's website`);
  else add("contact", false, 10, 10, personal.length ? `Contact email is a personal address (${personal[0]})`
    : company.length ? `Contact email ${company[0]} could not be matched to a company website` : "No company website or email to match");

  // 5. Stipend (10: an amount; 5: stated as unpaid)
  const stipend = i.stipend_amount === null || i.stipend_amount === undefined || i.stipend_amount === "" ? null : Number(i.stipend_amount);
  checks.push({ key: "stipend", ok: stipend === null ? false : stipend > 0 ? true : null, points: stipend === null ? 0 : stipend > 0 ? 10 : 5, max: 10,
    label: stipend === null ? "Stipend not stated" : stipend > 0 ? `Stipend stated: ₹${stipend.toLocaleString("en-IN")} a month` : "Stated as unpaid" });

  // 6. Posted recently (10: 14 days; 5: 30 days)
  const posted = i.posted_at ? Date.parse(i.posted_at) : NaN;
  const age = Number.isFinite(posted) ? Math.max(0, Math.floor((nowMs - posted) / DAY)) : null;
  checks.push({ key: "recent", ok: age === null ? null : age <= 30, points: age === null ? 0 : age <= 14 ? 10 : age <= 30 ? 5 : 0, max: 10,
    label: age === null ? "Date posted not known" : age === 0 ? "Posted today" : `Posted ${age} day${age === 1 ? "" : "s"} ago` });

  // 7. Duration (5)
  add("duration", Boolean(i.duration), 5, 5, i.duration ? `Duration stated: ${i.duration}` : "Duration not stated");

  // 8. Deadline (5)
  const dl = i.deadline ? Date.parse(`${i.deadline}T23:59:59+05:30`) : NaN;
  const dlOk = Number.isFinite(dl) ? dl > nowMs && dl < nowMs + 366 * DAY : board;
  add("deadline", dlOk, 5, 5, Number.isFinite(dl) ? (dlOk ? "Has a real apply-by date" : "The apply-by date looks wrong: check it")
    : board ? "No apply-by date: the company removes it from its board when it closes" : "No apply-by date");

  // 9. A proper description (5)
  const described = String(i.description || "").trim().length >= 200;
  add("description", described, 5, 5, described ? "Has a proper description of the work" : "Very little description of the work");

  // Red flags
  const flags = [];
  const fee = asksFee(words);
  if (fee) flags.push({ key: "fee", points: -40, label: "Asks the student to pay a fee or deposit" });
  if (chatOnly(words)) flags.push({ key: "chat", points: -20, label: "Contact or applying only through WhatsApp or Telegram" });
  if (personal.length) flags.push({ key: "personal_email", points: -15, label: `Uses a personal email address (${personal[0]})` });
  if (tooGood(words, stipend)) flags.push({ key: "too_good", points: -15, label: "Promises that sound too good to be true" });

  let score = checks.reduce((n, c) => n + c.points, 0) + flags.reduce((n, f) => n + f.points, 0);
  if (fee) score = Math.min(score, 30);
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, level: trustLevel(score), checks, flags };
}

export const trustLevel = (score) => (score >= TRUSTED_AT ? "trusted" : score >= CHECK_AT ? "check" : "low");
export const LEVEL_LABEL = { trusted: "Looks trusted", check: "Check before publishing", low: "Low trust" };

/** The key used to tell whether CampusCast already knows a company. */
export const companyKey = norm;
