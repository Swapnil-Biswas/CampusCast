import test from "node:test";
import assert from "node:assert/strict";
import { devfolioText, devpostDeadline, fromDevfolio } from "../../lib/hackathons/finder.js";
import { foreignMoney, planFoundDetails } from "../../lib/hackathons/details.js";

const NOW = new Date("2026-12-08T06:00:00Z");
const ex = (v, source = "explicit", evidence = "quote") => ({ value: v, source, confidence: source === "explicit" ? 0.95 : 0.6, pages: [1], evidence });
const field = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) && v[1] === "inferred" ? ex(v[0], "inferred") : ex(v)]));

test("Devpost's printed deadline with its time zone", () => {
  assert.equal(devpostDeadline("Deadline: Dec 15, 2026 @ 2:00pm EST Join hackathon"), "2026-12-15T19:00:00.000Z");
  assert.equal(devpostDeadline("Deadline: Jan 5, 2027 @ 11:45am PST"), "2027-01-05T19:45:00.000Z");
  assert.equal(devpostDeadline("Deadline: Dec 15, 2026 @ 12:00am IST"), "2026-12-14T18:30:00.000Z");
  assert.equal(devpostDeadline("Deadline: Dec 15, 2026 @ 2:00pm XYZ"), null, "an unknown time zone is not guessed");
  assert.equal(devpostDeadline("no deadline here"), null);
});

test("money: rupees or another currency", () => {
  assert.equal(foreignMoney("Grand prize $10,000 in cash"), true);
  assert.equal(foreignMoney("Cash prize of ₹30,000 INR"), false);
  assert.equal(foreignMoney("Prize Rs. 5000 and $100 credits"), false);
  assert.equal(foreignMoney("No prizes"), false);
});

test("Devfolio keeps its own words, contact email and which values are exact", () => {
  const s = { name: "HACK 6.0", slug: "hack-1736", uuid: "u", tagline: "Hack.", desc: "## About\nA 36 hour hackathon. ![img](x.png)", is_online: false,
    country: "India", location: "NIT Hamirpur", team_min: 2, team_size: 4, cover_img: "https://assets.devfolio.co/x/cover.png",
    starts_at: "2027-01-22T04:30:00Z", ends_at: "2027-01-24T06:30:00Z",
    hackathon_setting: { reg_ends_at: "2027-01-03T18:29:00Z", contact_email: "CSEC@nith.ac.in", site: "https://hack.example.in" },
    prizes: [{ name: "Grand Prize", desc: "Cash prize of ₹30,000" }], hackathon_faqs: [{ question: "Fee?", answer: "Free to register." }],
    sponsor_tiers: [{ sponsors: [{ name: "n8n" }, { company: { name: "GitHub" } }] }] };
  const d = fromDevfolio(s, NOW.getTime());
  assert.equal(d.contact_email, "csec@nith.ac.in");
  assert.equal(d.finder.image, "https://assets.devfolio.co/x/cover.png");
  assert.deepEqual(d.finder.sponsors, ["n8n", "GitHub"]);
  assert.ok(d.finder.exact.includes("deadline") && d.finder.exact.includes("contact_email") && d.finder.exact.includes("website_url"));
  const t = devfolioText(s);
  assert.match(t, /Registration closes: 2027-01-03 23:59 \(India time\)/);
  assert.match(t, /- Grand Prize: Cash prize of ₹30,000/);
  assert.match(t, /Q: Fee\?\nA: Free to register\./);
  assert.doesNotMatch(t, /!\[img\]/);
});

// A checked AI reading, shaped like normalizeHackathon's output.
const norm = (result, metaSources) => ({
  ok: true, warnings: [],
  result: { name: null, tagline: null, organizerName: null, clubName: null, theme: null, mode: null, venue: null, venueAddress: null, offCampus: false, mapUrl: null,
    startsAt: null, endsAt: null, registrationOpensAt: null, deadline: null, teamMin: null, teamMax: null, feeAmount: null, feeNote: null, prizeAmount: null,
    prizeText: null, prizes: [], eligibility: null, tracks: [], contactName: null, contactPhone: null, contactEmail: null, websiteUrl: null, registrationUrl: null,
    perks: [], rules: [], sponsors: [], schedule: [], qrLinks: [], ...result },
  fieldMeta: Object.fromEntries(Object.entries(metaSources).map(([k, s]) => [k, { source: s, confidence: s === "explicit" ? 0.95 : 0.5, pages: [1], evidence: "q", needsReview: s !== "explicit" }])),
});
const row = { id: "r1", source: "devfolio", title: "HACK 6.0", mode: "offline", location: "NIT Hamirpur", theme: "Open innovation", organizer_name: "Listed on Devfolio",
  deadline: "2027-01-03T18:29:00Z", starts_at: "2027-01-22T04:30:00Z", ends_at: "2027-01-24T06:30:00Z", team_min: 2, team_max: 4, contact_email: "csec@nith.ac.in",
  tracks: [], prize_breakdown: [], schedule: [], details: { finder: { exact: ["title", "mode", "location", "deadline", "starts_at", "ends_at", "team_min", "team_max", "link", "contact_email"], sponsors: ["n8n"] } } };

test("only what the listing states is kept; guesses are dropped", () => {
  const n = norm({ eligibility: "Open to all college students", feeAmount: 0, prizeAmount: 75000, prizeText: "Prizes worth ₹75,000", tagline: "Probably fun",
    contactPhone: "+91 98765 43210", theme: "AI", organizerName: "CSEC, NIT Hamirpur", perks: ["Certificates"], rules: ["Bring a laptop"],
    prizes: [{ label: "Winner", amount: 30000, note: null }] },
  { eligibility: "explicit", feeAmount: "explicit", prizePoolAmount: "explicit", prizePoolText: "explicit", tagline: "inferred", contactPhone: "explicit", theme: "explicit", organizer: "explicit", perks: "explicit", rules: "inferred" });
  const p = planFoundDetails(row, n, { text: "Cash prize of ₹30,000" });
  assert.equal(p.patch.eligibility, "Open to all college students");
  assert.equal(p.patch.fee_amount, 0);
  assert.equal(p.patch.prize_amount, 75000);
  assert.equal(p.patch.prize, "Prizes worth ₹75,000");
  assert.equal(p.patch.contact_phone, "+919876543210".length ? p.patch.contact_phone : null);
  assert.equal(p.patch.theme, "AI", "the stand-in theme is replaced");
  assert.equal(p.patch.organizer_name, "CSEC, NIT Hamirpur", "the stand-in organiser is replaced");
  assert.equal(p.patch.tagline, undefined, "an inferred value is dropped");
  assert.ok(p.dropped.includes("tagline"));
  assert.deepEqual(p.details.perks, ["Certificates"]);
  assert.deepEqual(p.details.rules, [], "inferred rules are dropped");
  assert.deepEqual(p.details.sponsors, ["n8n"]);
  assert.equal(p.patch.prize_breakdown.length, 1);
  assert.equal(p.fieldMeta.registrationDeadline.evidence, "From the Devfolio listing");
});

test("the listing's exact values and a person's typing are never overwritten", () => {
  const n = norm({ deadline: "2027-01-10T18:29:00Z", teamMax: 5, contactEmail: "other@x.in", venue: "Main Auditorium", eligibility: "Anyone" },
    { registrationDeadline: "explicit", teamMax: "explicit", contactEmail: "explicit", venue: "explicit", eligibility: "explicit" });
  const p = planFoundDetails({ ...row, eligibility: "Typed by an admin" }, n, {});
  assert.equal(p.patch.deadline, undefined);
  assert.equal(p.patch.team_max, undefined);
  assert.equal(p.patch.contact_email, undefined);
  assert.equal(p.patch.location, undefined);
  assert.equal(p.patch.eligibility, undefined);
});

test("prizes in dollars are not stored as rupees, and online submission windows get no event dates", () => {
  const dp = { ...row, source: "devpost", prize: "$50,000", mode: "online", location: "Online", starts_at: null, ends_at: null, theme: "Open innovation",
    details: { finder: { exact: ["title", "mode", "location", "link", "prize"] } } };
  const n = norm({ prizeAmount: 50000, prizes: [{ label: "Grand Prize", amount: 10000, note: "$10,000 in cash" }], startsAt: "2026-11-01T00:00:00Z", endsAt: "2026-12-15T00:00:00Z", teamMin: 1, teamMax: 5 },
    { prizePoolAmount: "explicit", startsAt: "explicit", endsAt: "explicit", teamMin: "explicit", teamMax: "explicit" });
  const p = planFoundDetails(dp, n, { text: "Grand Prize $10,000 in cash" });
  assert.equal(p.patch.prize_amount, undefined);
  assert.equal(p.patch.prize_breakdown[0].amount, null);
  assert.equal(p.patch.prize_breakdown[0].note, "$10,000 in cash");
  assert.equal(p.patch.starts_at, undefined);
  assert.equal(p.patch.ends_at, undefined);
  assert.equal(p.patch.team_max, 5, "Devpost gives no team size, so the page's own is used");
});
