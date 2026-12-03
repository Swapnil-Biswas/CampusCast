import test from "node:test";
import assert from "node:assert/strict";
import { createDraft, removePost, saveDraft, setStatus } from "../../lib/opportunities/manage.js";
import { KINDS } from "../../lib/opportunities/kinds.js";

const NOW = new Date("2026-12-02T20:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";

// A stand-in for the Supabase client: it returns one row and records what was written.
function fakeDb(row) {
  const writes = [];
  const ok = (rows) => ({ data: rows, error: null });
  const q = {
    select() { return this; },
    eq() { return this; },
    maybeSingle: async () => ({ data: row }),
    single: async () => ({ data: { id: ID }, error: null }),
    insert(obj) { writes.push({ op: "insert", obj }); return q; },
    update(obj) { writes.push({ op: "update", obj }); return { eq() { return { select: async () => ok([{ id: ID }]) }; } }; },
    delete() { writes.push({ op: "delete" }); return { eq() { return { select: async () => ok([{ id: ID }]) }; } }; },
  };
  return { from: () => q, rpc: async () => ({ data: true, error: null }), writes };
}

const complete = {
  title: "Edge AI for crop disease", organiser: null, field: "Machine learning", description: "Detect disease from leaf photos.", mentor_name: "Dr Asha Rao, Professor",
  how_to_apply: "Email your CV to the mentor.", deadline: "2026-12-20", link: "https://bmsit.in/research", status: "draft", published_at: null,
};

test("a new draft is created for the author with nothing filled in", async () => {
  const db = fakeDb(null);
  const r = await createDraft(db, KINDS.research, USER);
  assert.equal(r.id, ID);
  assert.deepEqual(db.writes[0], { op: "insert", obj: { author_id: USER, status: "draft" } });
});

test("saving a draft writes cleaned values and never the status", async () => {
  const db = fakeDb({ id: ID, status: "draft" });
  const r = await saveDraft(db, KINDS.research, ID, { title: "  Edge AI  ", link: "http://bad.example" }, NOW);
  assert.ok(r.error, "a bad link is refused");
  const ok = await saveDraft(db, KINDS.research, ID, { title: "  Edge AI  ", link: "" }, NOW);
  assert.equal(ok.ok, true);
  const upd = db.writes.at(-1).obj;
  assert.equal(upd.title, "Edge AI");
  assert.equal(upd.link, null);
  assert.equal("status" in upd, false);
});

test("publishing needs the person's confirmation", async () => {
  const db = fakeDb({ id: ID, ...complete });
  const r = await setStatus(db, KINDS.research, ID, "published", { confirmed: false, now: NOW });
  assert.match(r.error, /confirm/);
  assert.equal(db.writes.length, 0, "nothing is written without confirmation");
});

test("publishing an incomplete post is refused, naming what is missing", async () => {
  const db = fakeDb({ id: ID, ...complete, mentor_name: null, organiser: null });
  const r = await setStatus(db, KINDS.research, ID, "published", { confirmed: true, now: NOW });
  assert.match(r.error, /Organiser or mentor is needed/);
  assert.equal(db.writes.length, 0);
});

test("a complete post is published with a timestamp, and taken back to draft without confirmation", async () => {
  const db = fakeDb({ id: ID, ...complete });
  const r = await setStatus(db, KINDS.research, ID, "published", { confirmed: true, now: NOW });
  assert.equal(r.ok, true);
  assert.equal(db.writes[0].obj.status, "published");
  assert.equal(db.writes[0].obj.published_at, NOW.toISOString());
  const back = await setStatus(db, KINDS.research, ID, "draft", { now: NOW });
  assert.equal(back.ok, true);
  assert.equal(db.writes[1].obj.published_at, null);
});

test("a published post cannot be deleted until it is taken back to a draft", async () => {
  const r = await removePost(fakeDb({ id: ID, status: "published" }), KINDS.research, ID);
  assert.match(r.error, /back to a draft/);
  const ok = await removePost(fakeDb({ id: ID, status: "draft" }), KINDS.research, ID);
  assert.equal(ok.ok, true);
});

test("a published post must stay complete when it is edited", async () => {
  const db = fakeDb({ id: ID, status: "published" });
  const r = await saveDraft(db, KINDS.research, ID, { title: "Edge AI" }, NOW);
  assert.match(r.error, /needed before publishing/);
});

test("a bad id is refused before anything is read", async () => {
  const r = await setStatus(fakeDb({}), KINDS.research, "not-an-id", "published", { confirmed: true });
  assert.equal(r.error, "Invalid request.");
});
