import test from "node:test";
import assert from "node:assert/strict";
import { categoryLabel, cleanClubPage, cleanForm, cleanLink, cleanQuestions, entriesCsv, formIsOpen, mediaUrl, parsePostLink, parseTeam, teamText } from "../../lib/clubs/meta.js";

test("links must point at the site they say", () => {
  assert.equal(cleanLink("instagram_url", "instagram.com/bmsit.coding").value, "https://instagram.com/bmsit.coding");
  assert.equal(cleanLink("instagram_url", "http://www.instagram.com/x").value, "https://www.instagram.com/x");
  assert.match(cleanLink("instagram_url", "https://evil.example/instagram.com").error, /Instagram/);
  assert.equal(cleanLink("linkedin_url", "https://in.linkedin.com/company/x").value, "https://in.linkedin.com/company/x");
  assert.equal(cleanLink("whatsapp_url", "https://chat.whatsapp.com/AbC").value, "https://chat.whatsapp.com/AbC");
  assert.ok(cleanLink("whatsapp_url", "https://whatsapp.example/AbC").error);
  assert.equal(cleanLink("website_url", "").value, null);
  assert.ok(cleanLink("website_url", "not a link").error);
});

test("team lines become roles and names", () => {
  const team = parseTeam("President: Asha Rao\n\nVice President : Ravi\nJust A Name\n: \n");
  assert.deepEqual(team, [{ role: "President", name: "Asha Rao" }, { role: "Vice President", name: "Ravi" }, { role: "", name: "Just A Name" }]);
  assert.equal(teamText(team), "President: Asha Rao\nVice President: Ravi\nJust A Name");
});

test("the club page is cleaned, and only admins may rename", () => {
  const { row } = cleanClubPage({ about: "  We build.  ", category: "technical", founded: "2019", instagram_url: "instagram.com/x", name: "New", color: "#112233" });
  assert.equal(row.about, "We build.");
  assert.equal(row.founded, 2019);
  assert.equal(row.instagram_url, "https://instagram.com/x");
  assert.equal(row.name, undefined);
  assert.equal(cleanClubPage({ category: "other", name: "Renamed" }, { isAdmin: true }).row.name, "Renamed");
  assert.match(cleanClubPage({ category: "party" }).error, /category/);
  assert.match(cleanClubPage({ category: "other", contact_email: "nope" }).error, /email/);
  assert.match(cleanClubPage({ category: "other", founded: "19" }).error, /year/);
  assert.equal(categoryLabel("society"), "Professional societies");
});

test("Instagram and LinkedIn post links become official embeds", () => {
  assert.deepEqual(parsePostLink("https://www.instagram.com/p/C9abc_12/?igsh=xyz"),
    { site: "instagram", url: "https://www.instagram.com/p/C9abc_12/", embed: "https://www.instagram.com/p/C9abc_12/embed/captioned/" });
  assert.equal(parsePostLink("instagram.com/bmsit.coding/reel/DAbc9/").url, "https://www.instagram.com/reel/DAbc9/");
  assert.equal(parsePostLink("https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/").embed,
    "https://www.linkedin.com/embed/feed/update/urn:li:activity:7123456789012345678");
  assert.equal(parsePostLink("https://www.linkedin.com/posts/bmsit-coding_hiring-activity-7123456789012345678-AbCd?utm_source=x").url,
    "https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/");
  assert.equal(parsePostLink('<iframe src="https://www.linkedin.com/embed/feed/update/urn:li:share:7111111111111111111" height="500"></iframe>').site, "linkedin");
  assert.equal(parsePostLink("https://www.instagram.com/bmsit.coding/"), null);
  assert.equal(parsePostLink("https://evil.example/p/abc"), null);
  assert.equal(parsePostLink(""), null);
});

test("form questions are checked and keep their ids", () => {
  const { questions } = cleanQuestions([
    { id: "why", label: "Why join?", type: "long", required: true },
    { label: "Which team?", type: "choice", options: "Tech\nDesign\nTech" },
    { label: "Which team?", type: "weird" },
  ]);
  assert.equal(questions[0].id, "why");
  assert.equal(questions[1].id, "which_team");
  assert.deepEqual(questions[1].options, ["Tech", "Design"]);
  assert.equal(questions[2].id, "which_team_2");
  assert.equal(questions[2].type, "short");
  assert.match(cleanQuestions([{ label: "Pick", type: "choice", options: ["One"] }]).error, /two choices/);
  assert.match(cleanQuestions([{ label: " " }]).error, /words/);
});

test("form settings", () => {
  assert.match(cleanForm({ title: "x" }).error, /title/);
  assert.match(cleanForm({ title: "Core team", capacity: "1.5" }).error, /whole number/);
  const { row } = cleanForm({ title: "Core team", capacity: "120", status: "draft", closes_at: "2026-12-20T17:00" });
  assert.equal(row.capacity, 120);
  assert.equal(row.status, "draft");
  assert.ok(row.closes_at.startsWith("2026-12-20"));
  const now = new Date("2026-12-10").getTime();
  assert.equal(formIsOpen({ status: "open", closes_at: "2026-12-20" }, now), true);
  assert.equal(formIsOpen({ status: "open", closes_at: "2026-12-01" }, now), false);
  assert.equal(formIsOpen({ status: "draft" }, now), false);
});

test("the spreadsheet keeps formulas from running", () => {
  const form = { kind: "recruitment", questions: [{ id: "why", label: "Why?" }] };
  const csv = entriesCsv(form, [{ full_name: "=HYPERLINK(1)", usn: "1BY25", branch: "CSE", year: 1, email: "a@b.in", status: "selected", created_at: "2026-12-08T10:00:00Z", answers: { why: 'Say "hi", ok' } }]);
  assert.ok(csv.startsWith("﻿Name,USN"));
  assert.ok(csv.includes("'=HYPERLINK(1)"));
  assert.ok(csv.includes('"Say ""hi"", ok"'));
  assert.ok(csv.includes("Selected"));
});

test("logo addresses", () => {
  assert.equal(mediaUrl("https://x.supabase.co/", "a/logo-1.webp"), "https://x.supabase.co/storage/v1/object/public/club-media/a/logo-1.webp");
  assert.equal(mediaUrl("https://x.supabase.co", null), null);
});
