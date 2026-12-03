import test from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateAddress, LinkError, readLink } from "../../lib/opportunities/linkread.js";

const PUBLIC = [{ address: "93.184.216.34", family: 4 }];
const lookupPublic = async () => PUBLIC;
const lookupPrivate = async () => [{ address: "192.168.1.5", family: 4 }];
const longText = "<p>" + "Research programme details for students. ".repeat(12) + "</p>";
const page = (html, type = "text/html; charset=utf-8", status = 200) => new Response(html, { status, headers: { "content-type": type } });

test("private, local and reserved addresses are recognised", () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "192.168.1.1", "172.20.1.1", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1"]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "93.184.216.34", "2606:4700::1111"]) assert.equal(isPrivateAddress(ip), false, ip);
});

test("only https links are read", async () => {
  await assert.rejects(readLink("http://example.com/p", { lookup: lookupPublic }), LinkError);
  await assert.rejects(readLink("javascript:alert(1)", { lookup: lookupPublic }), LinkError);
  await assert.rejects(readLink("https://user:pw@example.com/p", { lookup: lookupPublic }), LinkError);
});

test("local names and private addresses are refused, including after a redirect", async () => {
  await assert.rejects(readLink("https://localhost/p", { lookup: lookupPublic }), /web address/);
  await assert.rejects(readLink("https://intranet/p", { lookup: lookupPublic }), /web address/);
  await assert.rejects(readLink("https://example.com/p", { lookup: lookupPrivate }), /public web address/);
  const fetchImpl = async () => new Response(null, { status: 302, headers: { location: "https://10.0.0.7/admin" } });
  await assert.rejects(readLink("https://example.com/p", { fetchImpl, lookup: lookupPublic }), /public web address/);
});

test("a readable page comes back as text; a page with almost no text is refused with advice", async () => {
  const ok = await readLink("https://paid-internship.example/p", { fetchImpl: async () => page(`<html><script>x()</script>${longText}</html>`), lookup: lookupPublic });
  assert.equal(ok.mime, "text/plain");
  assert.match(ok.bytes.toString("utf8"), /Research programme details/);
  assert.doesNotMatch(ok.bytes.toString("utf8"), /x\(\)/);
  await assert.rejects(readLink("https://example.com/p", { fetchImpl: async () => page("<div>Hi</div>"), lookup: lookupPublic }), /very little readable text/);
});

test("a PDF link is kept as the file; a failed page says so; other kinds are refused", async () => {
  const pdf = await readLink("https://example.com/x.pdf", { fetchImpl: async () => page("%PDF-1.4", "application/pdf"), lookup: lookupPublic });
  assert.equal(pdf.mime, "application/pdf");
  await assert.rejects(readLink("https://example.com/p", { fetchImpl: async () => page("nope", "text/html", 404), lookup: lookupPublic }), /answered 404/);
  await assert.rejects(readLink("https://example.com/v.mp4", { fetchImpl: async () => page("x", "video/mp4"), lookup: lookupPublic }), /cannot be read/);
});

test("entities and blocks are turned into readable lines", () => {
  const t = htmlToText("<h1>Fellowship &amp; grants</h1><p>Apply&nbsp;by 30 Nov</p><li>Item &#39;one&#39;</li><script>bad()</script>");
  assert.equal(t, "Fellowship & grants\nApply by 30 Nov\nItem 'one'");
});
