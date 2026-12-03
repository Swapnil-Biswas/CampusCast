import test from "node:test";
import assert from "node:assert/strict";
import { extractWithFallback } from "../../lib/exams/chain.js";
import { ExtractionError } from "../../lib/exams/provider.js";

const busy = () => { throw new ExtractionError("busy", "The free AI service is rate limited right now. Please try again in a minute.", true); };
const ok = async () => ({ input: { items: [] }, model: "m", usage: null, stopReason: "STOP" });
const pdf = Buffer.from("%PDF-1.4");
const photo = Buffer.from([0xff, 0xd8, 0xff]);

test("a photo skips text-only readers and keeps retrying the reader that can see images", async () => {
  const calls = [];
  const extractors = {
    gemini: async () => { calls.push("gemini"); busy(); },
    groq: async () => { calls.push("groq"); return ok(); },
  };
  await assert.rejects(
    extractWithFallback({ providers: [{ provider: "groq", apiKey: "g" }, { provider: "gemini", apiKey: "k" }], pdf: photo, mime: "image/jpeg", extractors, sleep: async () => {} }),
    (e) => e.code === "busy",
  );
  assert.deepEqual(calls, ["gemini"], "groq was never asked to read a photo");
});

test("a photo with only a text-only key gets a clear reason, not a misleading busy message", async () => {
  await assert.rejects(
    extractWithFallback({ providers: [{ provider: "groq", apiKey: "g" }], pdf: photo, mime: "image/png", extractors: { groq: ok } }),
    (e) => e.code === "image_unsupported" && /Gemini/.test(e.message),
  );
});

test("a PDF can still fall back from a busy reader to a backup", async () => {
  const out = await extractWithFallback({
    providers: [{ provider: "gemini", apiKey: "k" }, { provider: "groq", apiKey: "g" }], pdf, mime: "application/pdf",
    extractors: { gemini: busy, groq: ok }, sleep: async () => {},
  });
  assert.equal(out.provider, "groq");
});

test("a photo goes to OpenRouter, but a private file such as a resume photo does not", async () => {
  const providers = [{ provider: "openrouter", apiKey: "o" }];
  const out = await extractWithFallback({ providers, pdf: photo, mime: "image/jpeg", extractors: { openrouter: ok } });
  assert.equal(out.provider, "openrouter");
  await assert.rejects(
    extractWithFallback({ providers, pdf: photo, mime: "image/jpeg", task: { privateFile: true }, extractors: { openrouter: ok } }),
    { code: "image_unsupported" },
  );
});

