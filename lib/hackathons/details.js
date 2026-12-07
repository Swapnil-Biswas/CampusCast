import { extractWithFallback } from "../exams/chain.js";
import { HACKATHON_TASK } from "./task.js";
import { normalizeHackathon } from "./normalize.js";
import { planHackathonApply } from "./plan.js";
import { guessVenuePin } from "./process.js";
import { readLink } from "../opportunities/linkread.js";
import { devfolioText, devpostDeadline, SOURCE_NAMES } from "./finder.js";

// Fills in the details of a hackathon the finder found, as completely as the official listing allows and no further.
//   1. The listing's exact data (Devfolio's dates, team size, contact email; Devpost's deadline with its time zone) is kept
//      as it is: the AI never changes it.
//   2. The AI reads the listing's own words with the same rules as a poster (lib/hackathons/task.js): only what is written,
//      each value with a quote as evidence.
//   3. Only values the AI marks as written on the page ("explicit") are kept. Guesses are dropped, not shown.
//   4. Nothing a person typed is overwritten, and nothing is published: the draft still waits for an admin.

// The form's columns and the names the AI reading uses for them (lib/hackathons/normalize.js).
export const META_KEY = {
  title: "name", tagline: "tagline", theme: "theme", mode: "mode", location: "venue", map_url: "mapLink", venue_address: "venueAddress",
  starts_at: "startsAt", ends_at: "endsAt", registration_opens_at: "registrationOpensAt", deadline: "registrationDeadline",
  prize: "prizePoolText", prize_amount: "prizePoolAmount", fee_amount: "feeAmount", fee_note: "feeNote", eligibility: "eligibility", tracks: "tracks",
  contact_name: "contactName", contact_phone: "contactPhone", contact_email: "contactEmail", website_url: "websiteUrl", link: "registrationUrl",
  team_min: "teamMin", team_max: "teamMax", organizer_name: "organizer",
};
const DEFAULT_EXACT = {
  devfolio: ["title", "mode", "location", "registration_opens_at", "deadline", "starts_at", "ends_at", "team_min", "team_max", "link"],
  devpost: ["title", "mode", "location", "link", "prize"],
  hackerearth: ["title", "mode", "location", "deadline", "link"],
  unstop: ["title", "mode", "location", "organizer_name", "registration_opens_at", "deadline", "ends_at", "team_min", "team_max", "link"],
  hack4hack: ["title", "mode", "location", "registration_opens_at", "deadline", "starts_at", "ends_at", "link"],
};
const empty = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
// Values the finder only put in as a stand-in, which the listing's own words may replace.
const placeholder = (key, v, row) => (key === "theme" && v === "Open innovation")
  || (key === "organizer_name" && /^Listed on /.test(String(v || "")))
  || ((key === "team_min" || key === "team_max") && !(row.details?.finder?.exact || DEFAULT_EXACT[row.source] || []).includes(key));

/** Does the listing state its money in another currency (dollars, euros…) and never in rupees? */
export const foreignMoney = (text) => !/₹|\bRs\.?\s?\d|\bINR\b|rupee|lakh/i.test(String(text)) && /[$€£]|\bUSD\b|\bEUR\b|\bGBP\b/.test(String(text));

/**
 * Pure: what to write into a found draft from a checked AI reading.
 * @param row   the draft (from hackathon_finder_pending)
 * @param norm  normalizeHackathon(...) output
 * @returns { patch, details, fieldMeta, dropped: string[] }
 */
export function planFoundDetails(row, norm, { text = "", now = new Date() } = {}) {
  const exact = new Set(row.details?.finder?.exact?.length ? row.details.finder.exact : DEFAULT_EXACT[row.source] || []);
  const { patch } = planHackathonApply({ ...row, club_id: null, details: {} }, norm, { force: true, clubs: [], now });
  const meta = norm.fieldMeta || {};
  const dropped = [];
  for (const k of ["title", "club_id", "details", "off_campus", "venue_lat", "venue_lng", "route_km", "route_minutes", "route_source"]) delete patch[k];

  // Online submission-window hackathons (Devpost, HackerEarth): the page's "dates" are the submission period, not an event,
  // and its times are often in another time zone (PT, ET), so no event dates or programme are taken from it.
  if (row.source === "devpost" || row.source === "hackerearth") { delete patch.starts_at; delete patch.ends_at; delete patch.schedule; }

  for (const k of Object.keys(patch)) {
    const m = META_KEY[k] && meta[META_KEY[k]];
    if (exact.has(k)) { delete patch[k]; continue; }                                         // the listing's exact value stays
    if (!empty(row[k]) && !placeholder(k, row[k], row)) { delete patch[k]; continue; }       // never overwrite
    if (META_KEY[k] && (!m || m.source !== "explicit")) { dropped.push(k); delete patch[k]; } // only what is written
  }
  // The prize text is built from the amount when no text is printed: keep it only if one of them was written.
  if (patch.prize && meta.prizePoolText?.source !== "explicit" && meta.prizePoolAmount?.source !== "explicit") { delete patch.prize; dropped.push("prize"); }
  // Amounts in another currency must not be stored as rupees.
  if (foreignMoney(text)) {
    delete patch.prize_amount;
    if (patch.prize_breakdown) patch.prize_breakdown = patch.prize_breakdown.map((p) => ({ ...p, amount: null }));
  }
  // A team size from the page only if both ends make sense together.
  const tMin = patch.team_min ?? row.team_min, tMax = patch.team_max ?? row.team_max;
  if (tMin > tMax) { delete patch.team_min; delete patch.team_max; }
  // Dates must stay in order (the database checks this too).
  const opens = patch.registration_opens_at, closes = patch.deadline ?? row.deadline;
  if (opens && closes && new Date(opens) > new Date(closes)) delete patch.registration_opens_at;
  if (!empty(row.prize_breakdown)) delete patch.prize_breakdown;
  if (!empty(row.schedule)) delete patch.schedule;

  const explicitList = (key) => (meta[key]?.source === "explicit" ? norm.result[key] || [] : []);
  const listingSponsors = row.details?.finder?.sponsors || [];
  const details = {
    perks: explicitList("perks"), rules: explicitList("rules"),
    sponsors: [...new Set([...listingSponsors, ...explicitList("sponsors")])].slice(0, 20),
  };

  const source = SOURCE_NAMES[row.source] || "the listing";
  const fieldMeta = {};
  for (const k of exact) if (META_KEY[k] || k === "title") fieldMeta[k === "title" ? "name" : META_KEY[k]] = { confidence: 1, source: "explicit", pages: [], evidence: `From the ${source} listing`, needsReview: false };
  for (const k of Object.keys(patch)) if (META_KEY[k] && meta[META_KEY[k]]) fieldMeta[META_KEY[k]] = meta[META_KEY[k]];
  return { patch, details, fieldMeta, dropped: [...new Set(dropped)] };
}

/** Does the listing page still open? true / false, or null when the site does not allow it to be checked. */
export async function pageOpens(url, fetchImpl = fetch) {
  if (!url || /devpost\.com/i.test(url)) return null;      // Devpost refuses automated requests: not checked
  try {
    const res = await fetchImpl(url, { method: "GET", redirect: "follow", headers: { "user-agent": "CampusCast-HackathonFinder/1.0", accept: "text/html" }, signal: AbortSignal.timeout(12000) });
    if ([401, 403, 429].includes(res.status)) return null;
    return res.status < 400;
  } catch { return false; }
}

// Marks a draft as done with the listing's own details only (the site does not allow its page to be read).
const listingOnly = (db, secret, row, now, why) => db.rpc("hackathon_finder_fill", {
  p_secret: secret, p_id: row.id, p_patch: {}, p_details: {}, p_finder: { filledAt: now.toISOString(), listingOnly: true, note: why, error: null },
});

let devfolioCache = null;
async function devfolioListing(id, fetchImpl) {
  if (!devfolioCache) {
    const res = await fetchImpl("https://api.devfolio.co/api/search/hackathons", {
      method: "POST", headers: { "content-type": "application/json", "user-agent": "CampusCast-HackathonFinder/1.0" },
      body: JSON.stringify({ type: "application_open", from: 0, size: 100 }), signal: AbortSignal.timeout(15000),
    });
    const d = res.ok ? await res.json() : null;
    devfolioCache = new Map((d?.hits?.hits || []).map((h) => [String(h._source?.uuid || h._source?.slug), h._source]));
    setTimeout(() => { devfolioCache = null; }, 10 * 60e3).unref?.();
  }
  return devfolioCache.get(String(id)) || null;
}

/**
 * Fills the details of a few found drafts. Works with the daily job's client (and the job secret) or an admin's own client.
 * @returns [{ id, title, ok, filled?: string[], error? }]
 */
export async function fillFoundDetails({ db, secret = "", providers, fetchImpl = fetch, limit = 3, budgetMs = 35000, now = new Date(), geo } = {}) {
  const started = Date.now();
  const { data: rows, error } = await db.rpc("hackathon_finder_pending", { p_secret: secret, p_limit: limit });
  if (error) throw new Error(error.message);
  const out = [];
  for (const row of rows || []) {
    if (Date.now() - started > budgetMs) break;
    const finder = row.details?.finder || {};
    try {
      let text = finder.text || null;
      const extra = {}, extraDetails = {}, extraFinder = { linkOk: await pageOpens(row.source_url, fetchImpl) };
      if (extraFinder.linkOk === false) throw new Error("The listing page did not open: it may have been taken down.");
      if (!text && row.source === "devfolio") {
        const s = await devfolioListing(row.source_id, fetchImpl);
        if (s) { text = devfolioText(s); extraFinder.text = text; }
      }
      // Devpost does not allow its hackathon pages to be read automatically (it answers 403), so its listing details are all
      // there is. The same goes for any site that refuses: it is respected, never worked around, and not asked again.
      if (!text && row.source === "devpost") { await listingOnly(db, secret, row, now, "Devpost does not allow its pages to be read automatically."); out.push({ id: row.id, title: row.title, ok: true, filled: [], listingOnly: true }); continue; }
      if (!text && row.source_url) {
        let page;
        try { page = await readLink(row.source_url, { fetchImpl }); }
        catch (e) {
          if (/answered (401|403|429)/.test(String(e?.message))) { await listingOnly(db, secret, row, now, "The site does not allow its page to be read automatically."); out.push({ id: row.id, title: row.title, ok: true, filled: [], listingOnly: true }); continue; }
          throw e;
        }
        if (page.mime === "text/plain") text = page.bytes.toString("utf8");
      }
      if (!text || text.replace(/\s/g, "").length < 150) throw new Error("The listing has too little text to read.");
      // Devpost prints the exact deadline with its time zone: that replaces the end-of-day estimate.
      const dl = row.source === "devpost" ? devpostDeadline(text) : null;
      if (dl && new Date(dl).getTime() > now.getTime()) { extra.deadline = dl; extraFinder.exact = [...new Set([...(finder.exact || DEFAULT_EXACT.devpost), "deadline"])]; }

      const intro = `This is the official ${SOURCE_NAMES[row.source]} listing of a hackathon (${row.source_url}), not a poster. Read it with the same rules: record only what it states.`
        + (foreignMoney(text) ? " Its prizes are not in rupees: write each amount as printed in the prize's note and leave the amounts null." : "")
        + " Times on this page are already in India time unless a time zone is printed.";
      const ai = await extractWithFallback({ providers, pdf: Buffer.from(`${intro}\n\n${text}`, "utf8"), mime: "text/plain", task: HACKATHON_TASK, filename: "listing.txt", departments: [], fetchImpl });
      const norm = normalizeHackathon(ai.input, { clubs: [], now });
      if (!norm.ok) throw new Error(norm.error);
      const rowNow = { ...row, ...extra, details: { ...row.details, finder: { ...finder, ...extraFinder } } };
      const plan = planFoundDetails(rowNow, norm, { text, now });
      const patch = { ...plan.patch, ...extra };

      // Outside BMSIT, in person: say so, and find the venue on the map when it is near enough to matter (lib/hackathons/geo.js).
      const mode = patch.mode || row.mode;
      if (mode !== "online" && !/\bBMSIT\b|BMS Institute of Technology/i.test(`${row.location} ${patch.venue_address || ""}`)) {
        patch.off_campus = true;
        const pin = await guessVenuePin({ venue: patch.location || row.location, venueAddress: patch.venue_address || row.venue_address, mapUrl: patch.map_url }, geo);
        if (pin) Object.assign(patch, { venue_lat: pin.lat, venue_lng: pin.lng, route_km: pin.km, route_minutes: pin.minutes, route_source: pin.source });
      }
      if (extra.deadline) plan.fieldMeta.registrationDeadline = { confidence: 1, source: "explicit", pages: [], evidence: "Deadline printed on the Devpost page", needsReview: false };
      Object.assign(extraDetails, plan.details);
      const { error: fillErr } = await db.rpc("hackathon_finder_fill", {
        p_secret: secret, p_id: row.id, p_patch: patch, p_details: extraDetails,
        p_finder: { ...extraFinder, filledAt: now.toISOString(), model: `${ai.provider}:${ai.model}`, fieldMeta: plan.fieldMeta, filled: Object.keys(patch), dropped: plan.dropped, warnings: norm.warnings.slice(0, 15), error: null },
      });
      if (fillErr) throw new Error(fillErr.message);
      out.push({ id: row.id, title: row.title, ok: true, filled: Object.keys(patch) });
    } catch (e) {
      const message = String(e?.message || e).slice(0, 200);
      const gone = /did not open/.test(message);
      await db.rpc("hackathon_finder_fill", { p_secret: secret, p_id: row.id, p_patch: {}, p_details: {}, p_finder: { attempts: gone ? 3 : (finder.attempts || 0) + 1, error: message, ...(gone ? { linkOk: false } : {}) } });
      out.push({ id: row.id, title: row.title, ok: false, error: message });
      if (e?.code === "not_configured") break;
    }
  }
  return out;
}
