import test from "node:test";
import assert from "node:assert/strict";
import { devpostDates, devpostPrize, fromDevfolio, fromDevpost, fromHackerEarth, plainText, rankFound, registrationClock, stillListed } from "../../lib/hackathons/finder.js";

const NOW = Date.parse("2026-12-08T06:00:00Z");
const H = 3600e3, DAY = 24 * H;

test("Devfolio: an open hackathon in India becomes a draft", () => {
  const d = fromDevfolio({ name: "Hack Nexus 2027", slug: "hacknexus", uuid: "u1", tagline: "Build", desc: "# Big **hack**", is_online: false,
    city: "Nagpur", country: "India", location: "Nagpur, Maharashtra, India", team_min: 2, team_size: 4,
    starts_at: "2027-01-30T04:30:00+00:00", ends_at: "2027-01-31T04:30:00+00:00",
    hackathon_setting: { reg_starts_at: "2026-11-01T00:00:00+00:00", reg_ends_at: "2026-12-15T18:29:00+00:00" }, themes: [{ name: "AI" }] }, NOW);
  assert.equal(d.source, "devfolio");
  assert.equal(d.link, "https://hacknexus.devfolio.co/");
  assert.equal(d.mode, "offline");
  assert.equal(d.location, "Nagpur, Maharashtra, India");
  assert.equal(d.deadline, "2026-12-15T18:29:00.000Z");
  assert.deepEqual([d.team_min, d.team_max, d.theme], [2, 4, "AI"]);
  assert.equal(d.description, "Big hack");
});

test("Devfolio: closed, private, or offline outside India is skipped", () => {
  const base = { name: "X Hack", slug: "x", is_online: false, country: "India", hackathon_setting: { reg_ends_at: "2026-12-15T00:00:00Z" } };
  assert.ok(fromDevfolio(base, NOW));
  assert.equal(fromDevfolio({ ...base, hackathon_setting: { reg_ends_at: "2026-12-01T00:00:00Z" } }, NOW), null);
  assert.equal(fromDevfolio({ ...base, private: true }, NOW), null);
  assert.equal(fromDevfolio({ ...base, country: "Thailand" }, NOW), null);
  assert.ok(fromDevfolio({ ...base, country: "Thailand", is_online: true }, NOW), "online is fine wherever it is run from");
});

test("Devpost dates", () => {
  assert.deepEqual(devpostDates("Oct 27 - Dec 22, 2026"), { start: "2026-10-27", end: "2026-12-22" });
  assert.deepEqual(devpostDates("Dec 01, 2026 - Jan 05, 2027"), { start: "2026-12-01", end: "2027-01-05" });
  assert.deepEqual(devpostDates("Dec 1 - 5, 2026"), { start: "2026-12-01", end: "2026-12-05" });
  assert.deepEqual(devpostDates("Nov 20 - Jan 10, 2027"), { start: "2026-11-20", end: "2027-01-10" });
  assert.equal(devpostDates("soon"), null);
});

test("Devpost: prizes, deadline at 11:59 PM India time, and the size filter", () => {
  assert.equal(devpostPrize("$<span data-currency-value>120,000</span>"), "$120,000");
  assert.equal(devpostPrize("$<span>0</span>"), null);
  const h = { id: 5, title: "QNX Global Hackathon", url: "https://qnx.devpost.com/", open_state: "open", displayed_location: { location: "Online" },
    submission_period_dates: "Nov 01 - Dec 15, 2026", prize_amount: "$<span>50,000</span>", registrations_count: 900, organization_name: "QNX" };
  const d = fromDevpost(h, NOW);
  assert.equal(d.deadline, "2026-12-15T18:29:00.000Z");
  assert.equal(d.prize, "$50,000");
  assert.equal(d.organizer_name, "QNX");
  assert.equal(fromDevpost({ ...h, registrations_count: 12 }, NOW), null, "small events are left out");
  assert.ok(fromDevpost({ ...h, registrations_count: 12, prize_amount: "₹<span>35,000</span>" }, NOW), "rupee prizes are kept");
  assert.equal(fromDevpost({ ...h, displayed_location: { location: "Toronto, Canada" } }, NOW), null);
  assert.equal(fromDevpost({ ...h, invite_only: true }, NOW), null);
});

test("HackerEarth: only open hackathons", () => {
  const e = { title: "ContextCon", url: "https://www.hackerearth.com/challenges/hackathon/contextcon/", status: "ONGOING", start_utc_tz: "2026-11-07 13:30:00+00:00", end_utc_tz: "2027-01-17 17:30:00+00:00" };
  assert.equal(fromHackerEarth(e, NOW).source_id, "contextcon");
  assert.equal(fromHackerEarth({ ...e, url: "https://www.hackerearth.com/challenges/competitive/x/" }, NOW), null);
  assert.equal(fromHackerEarth({ ...e, end_utc_tz: "2026-12-01 00:00:00+00:00" }, NOW), null);
});

test("India first, then by deadline, without repeats", () => {
  const r = rankFound([
    { title: "Online A", location: "Online", deadline: "2026-12-09" },
    { title: "Pune Hack", location: "Pune, India", deadline: "2026-12-20" },
    { title: "online a", location: "Online", deadline: "2026-12-10" },
  ]);
  assert.deepEqual(r.map((x) => x.title), ["Pune Hack", "Online A"]);
});

test("plain text from markdown and HTML", () => {
  assert.equal(plainText("<p>Hi&nbsp;<b>there</b></p> [link](https://x.y)"), "Hi there link");
  assert.equal(plainText("a ".repeat(500), 20).length <= 20, true);
});

test("the countdown is only about registration, then 24 hours until it leaves", () => {
  const h = { deadline: new Date(NOW + 3 * DAY).toISOString(), starts_at: new Date(NOW + 10 * DAY).toISOString() };
  assert.deepEqual(registrationClock(h, NOW), { at: NOW + 3 * DAY, label: "Registration closes in", tone: "open" });
  assert.equal(registrationClock(h, NOW + 2 * DAY).tone, "closing");
  assert.deepEqual(registrationClock(h, NOW + 3 * DAY + H), { at: NOW + 4 * DAY, label: "Registration closed · hidden from the list in", tone: "closed" });
  assert.equal(registrationClock(h, NOW + 4 * DAY + 1), null);
  assert.equal(registrationClock({ ...h, registration_opens_at: new Date(NOW + DAY).toISOString() }, NOW).label, "Registration opens in");
  assert.equal(registrationClock({ ...h, status: "cancelled" }, NOW), null);
  assert.equal(stillListed(h, NOW + 4 * DAY - 1), true);
  assert.equal(stillListed(h, NOW + 4 * DAY + 1), false);
  assert.equal(stillListed({}, NOW), true, "no dates yet: still listed");
});
