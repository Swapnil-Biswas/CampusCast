import dns from "node:dns/promises";
import net from "node:net";
import { isHttpsUrl } from "./core.js";

// Reads a web page or PDF that a person gives us. Safety first: https only, no private or local addresses (checked on
// every redirect), a time limit and a size limit. The page is read as text; scripts, styles and tags are dropped.

export const MAX_BYTES = 3_000_000;
export const MAX_TEXT = 60_000;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

export function isPrivateAddress(ip) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
  }
  if (!net.isIPv4(ip)) return true;
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export class LinkError extends Error {
  constructor(message) { super(message); this.name = "LinkError"; }
}

// The text of an HTML page: scripts and styles removed, block tags become line breaks, entities decoded.
export function htmlToText(html) {
  const decode = (s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
  const text = decode(String(html)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|header|footer)>/gi, "\n")
    .replace(/<[^>]+>/g, " "));
  return text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n").slice(0, MAX_TEXT);
}

async function assertPublicHost(hostname, lookup) {
  if (net.isIP(hostname)) {
    if (isPrivateAddress(hostname)) throw new LinkError("That address is not a public web address.");
    return;
  }
  if (hostname === "localhost" || !hostname.includes(".") || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new LinkError("Please give a full public web address (for example https://example.com/programme).");
  }
  const addresses = await lookup(hostname, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new LinkError("That address is not a public web address.");
  }
}

/**
 * Fetches the link and returns { mime, bytes, finalUrl }. mime is text/plain (a readable page, already turned into text),
 * or application/pdf (the file itself). Other kinds are refused.
 */
export async function readLink(raw, { fetchImpl = fetch, lookup = dns.lookup } = {}) {
  const start = String(raw || "").trim();
  if (!isHttpsUrl(start) || !start) throw new LinkError("The link must start with https:// and be a full web address.");
  let url = new URL(start);
  for (let hop = 0; ; hop++) {
    if (url.protocol !== "https:" || url.username || url.password) throw new LinkError("Only plain https links can be read.");
    await assertPublicHost(url.hostname, lookup);
    const res = await fetchImpl(url, {
      redirect: "manual",
      headers: { "user-agent": "CampusCast-reader/1.0", accept: "text/html,application/pdf,text/plain;q=0.9" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      if (hop >= MAX_REDIRECTS) throw new LinkError("The link redirects too many times.");
      url = new URL(res.headers.get("location"), url);
      continue;
    }
    if (!res.ok) throw new LinkError(`The page did not open (it answered ${res.status}).`);
    const type = (res.headers.get("content-type") || "").toLowerCase();
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_BYTES) throw new LinkError("That page or file is too large to read (over 3 MB).");
    if (type.includes("application/pdf")) return { mime: "application/pdf", bytes, finalUrl: url.href };
    if (type.includes("text/html") || type.includes("text/plain")) {
      const text = type.includes("text/html") ? htmlToText(bytes.toString("utf8")) : bytes.toString("utf8").slice(0, MAX_TEXT);
      if (text.replace(/\s/g, "").length < 200) {
        throw new LinkError("The page has very little readable text. It may load its content with scripts. Save it as a PDF or a screenshot and upload that instead.");
      }
      return { mime: "text/plain", bytes: Buffer.from(text, "utf8"), finalUrl: url.href };
    }
    throw new LinkError("This kind of link cannot be read. Use a web page, a PDF, or a photo.");
  }
}
