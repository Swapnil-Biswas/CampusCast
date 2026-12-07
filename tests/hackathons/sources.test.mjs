import test from "node:test";
import assert from "node:assert/strict";
import { fromHack4Hack, fromUnstop, hack4hackEvent, hack4hackList, rupeesFrom, unstopPrizes } from "../../lib/hackathons/finder.js";

const NOW = Date.parse("2026-12-08T06:00:00Z");

test("Unstop: an open hackathon with its exact fee, team, organiser and prizes", () => {
  const x = { id: 1840666, type: "hackathons", regn_open: 1, visibility: "public", title: "DCC Hackathon 2026", region: "offline",
    seo_url: "https://unstop.com/hackathons/dcc-hackathon-2026-1840666", organisation: { name: "Jai Hind College, Mumbai" },
    address_with_country_logo: { address: "", city: "Mumbai", state: "Maharashtra" }, isPaid: true, payment_services: [{ amount: 400 }],
    end_date: "2026-12-20T18:00:00+05:30", details: "<p>Build <b>secure</b> apps.</p><ul><li>Free food</li></ul>",
    regnRequirements: { start_regn_dt: "2026-11-01T00:00:00+05:30", end_regn_dt: "2026-12-13T23:59:00+05:30", min_team_size: 2, max_team_size: 4 },
    prizes: [{ rank: "Winner", cash: 15000, currencyCode: "INR", others: "Trophy" }, { rank: "Best Girls Team", cash: null, currencyCode: "INR", others: "Goodies" }],
    workfunction: [{ name: "Cybersecurity" }], logoUrl2: "https://d8it4huxumps7.cloudfront.net/x.png" };
  const d = fromUnstop(x, NOW);
  assert.equal(d.source, "unstop");
  assert.equal(d.deadline, "2026-12-13T18:29:00.000Z");
  assert.equal(d.location, "Mumbai, Maharashtra");
  assert.equal(d.organizer_name, "Jai Hind College, Mumbai");
  assert.deepEqual([d.team_min, d.team_max, d.fee_amount, d.mode, d.theme], [2, 4, 400, "offline", "Cybersecurity"]);
  assert.deepEqual(d.prize_breakdown, [{ label: "Winner", amount: 15000, note: "Trophy" }, { label: "Best Girls Team", amount: null, note: "Goodies" }]);
  assert.ok(d.finder.exact.includes("fee_amount") && d.finder.exact.includes("prize_breakdown") && d.finder.exact.includes("organizer_name"));
  assert.match(d.finder.text, /Registration fee: ₹400/);
  assert.match(d.finder.text, /- Free food/);
  assert.equal(fromUnstop({ ...x, isPaid: false }, NOW).fee_amount, 0, "not paid on Unstop means free");
  assert.equal(fromUnstop({ ...x, regn_open: 0 }, NOW), null);
  assert.equal(fromUnstop({ ...x, regnRequirements: { ...x.regnRequirements, end_regn_dt: "2026-12-01T00:00:00+05:30" } }, NOW), null);
  assert.equal(fromUnstop({ ...x, type: "competitions" }, NOW), null);
});

test("Unstop prizes in another currency are not counted as rupees", () => {
  assert.deepEqual(unstopPrizes([{ rank: "Winner", cash: 500, currencyCode: "USD" }]), [{ label: "Winner", amount: null, note: "USD 500" }]);
});

test("rupee amounts written short", () => {
  assert.equal(rupeesFrom("₹1L in prizes"), 100000);
  assert.equal(rupeesFrom("₹3.5L in prizes"), 350000);
  assert.equal(rupeesFrom("₹50K in prizes"), 50000);
  assert.equal(rupeesFrom("₹1,00,000"), 100000);
  assert.equal(rupeesFrom("$1,500 in prizes"), null);
});

const LLMS = `# Hack4Hack
## Global Startup Challenge
- [Not a hackathon](https://hack4hack.com/startup-challenge): pitch
## Live and upcoming hackathons

- [Code Clash 2026](https://hack4hack.com/hackathons/code-clash-2026-mfot): Online Hackathon by Hack4Hack; 21 Dec 2026 – 22 Dec 2026; Online; Open Innovation, AI / ML; ₹1L in prizes; free to enter; register by 14 Dec 2026
- [Pitch 2026](https://hack4hack.com/hackathons/pitch-2026-lqp5): Online Startup Pitch Competition by Pitch 2026; 11 Nov 2026 – 13 Dec 2026; Online; Open Innovation; ₹3.5L in prizes
- [US Hack](https://hack4hack.com/hackathons/us-hack-ab12): Online Hackathon by X; USA only; 1 Jan 2027
## Main pages
- [Hackathons](https://hack4hack.com/hackathons): list`;

test("Hack4Hack: its list of live hackathons, without pitch competitions or USA-only ones", () => {
  const list = hack4hackList(LLMS);
  assert.deepEqual(list.map((x) => x.name), ["Code Clash 2026"]);
});

test("Hack4Hack: exact dates, deadline, fee and prizes from the page's schema.org data", () => {
  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Event","name":"Code Clash 2026","description":"A two-round hackathon.",
    "startDate":"2026-12-21T04:30:00.000Z","endDate":"2026-12-26T12:30:00.000Z","eventAttendanceMode":"https://schema.org/OnlineEventAttendanceMode",
    "image":["https://hack4hack.com/api/media/hackathons/code-clash/banner.jpg"],
    "offers":[{"@type":"Offer","price":0,"priceCurrency":"INR","validFrom":"2026-12-05T15:22:34.010Z","validThrough":"2026-12-14T18:29:00.000Z"}]}</script>`;
  const ev = hack4hackEvent(html);
  const d = fromHack4Hack(hack4hackList(LLMS)[0], ev, NOW);
  assert.equal(d.deadline, "2026-12-14T18:29:00.000Z");
  assert.equal(d.starts_at, "2026-12-21T04:30:00.000Z");
  assert.deepEqual([d.mode, d.fee_amount, d.prize, d.prize_amount, d.organizer_name, d.theme], ["online", 0, "₹1L in prizes", 100000, "Hack4Hack", "Open Innovation"]);
  assert.deepEqual(d.tracks, ["Open Innovation", "AI / ML"]);
  assert.equal(d.finder.image, "https://hack4hack.com/api/media/hackathons/code-clash/banner.jpg");
  assert.equal(fromHack4Hack(hack4hackList(LLMS)[0], { ...ev, offers: [{ ...ev.offers[0], validThrough: "2026-12-01T00:00:00Z" }], startDate: "2026-12-02T00:00:00Z" }, NOW), null);
});
