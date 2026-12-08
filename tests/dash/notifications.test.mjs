import test from "node:test";
import assert from "node:assert/strict";
import { groupNotifications, inTab, notifCategory, notifGroup } from "../../lib/dash/notifications.js";

test("each notification lands in one tab", () => {
  assert.equal(notifCategory({ kind: "exam_notice", url: "/dashboard/exams" }), "notices");
  assert.equal(notifCategory({ kind: "announcement", url: "/dashboard?open=1" }), "notices");
  assert.equal(notifCategory({ kind: "message", url: "/dashboard/messages/1" }), "people");
  assert.equal(notifCategory({ kind: "mentor_session" }), "people");
  assert.equal(notifCategory({ kind: "workshop" }), "events");
  assert.equal(notifCategory({ kind: "something_new", url: "/dashboard/hackathons/9" }), "events", "the page it opens decides when the kind is unknown");
  assert.equal(notifCategory({ kind: "verification", url: "/dashboard" }), "account");
  assert.equal(notifCategory({}), "notices");
});

test("Unread shows only unread ones", () => {
  assert.equal(inTab({ read_at: null }, "unread"), true);
  assert.equal(inTab({ read_at: "2026-12-08T00:00:00Z" }, "unread"), false);
  assert.equal(inTab({ kind: "message" }, "all"), true);
});

test("days are counted in India time", () => {
  const now = Date.parse("2026-12-08T20:00:00Z");                       // 9 Dec, 1:30 am in India
  assert.equal(notifGroup("2026-12-08T19:00:00Z", now), "Today");       // 9 Dec, 12:30 am in India
  assert.equal(notifGroup("2026-12-08T17:00:00Z", now), "Yesterday");   // 8 Dec, 10:30 pm in India
  assert.equal(notifGroup("2026-12-04T10:00:00Z", now), "This week");
  assert.equal(notifGroup("2026-11-20T10:00:00Z", now), "This month");
  assert.equal(notifGroup("2026-09-01T10:00:00Z", now), "Earlier");
  const g = groupNotifications([{ created_at: "2026-12-08T19:00:00Z" }, { created_at: "2026-12-08T18:40:00Z" }, { created_at: "2026-12-05T00:00:00Z" }], now);
  assert.deepEqual(g.map((x) => [x.label, x.list.length]), [["Today", 2], ["This week", 1]]);
});

test("chat messages are merged into one row per conversation, with who sent each line", async () => {
  const { chatPerson, mergeChats } = await import("../../lib/dash/notifications.js");
  const u = "/dashboard/messages?t=1";
  const list = [
    { id: 1, kind: "message", title: "New message from Swapnil Biswas", body: "fine", url: u, created_at: "2026-12-08T11:39:00Z", read_at: null },
    { id: 2, kind: "message_sent", title: "Message sent to Swapnil Biswas", body: "okay done", url: u, created_at: "2026-12-08T11:39:00Z", read_at: "x" },
    { id: 3, kind: "exam_notice", title: "Exam tomorrow", url: "/dashboard/exams", created_at: "2026-12-08T08:30:00Z" },
    { id: 4, kind: "message", title: "New message from Swapnil Biswas", body: "Is it available?", url: u, created_at: "2026-12-08T11:36:00Z", read_at: "x" },
    { id: 5, kind: "message", title: "New message from Asha", body: "hi", url: "/dashboard/messages?t=2", created_at: "2026-12-08T07:00:00Z", read_at: null },
  ];
  const m = mergeChats(list);
  assert.deepEqual(m.map((x) => (x.thread ? `chat:${x.name}` : x.id)), ["chat:Swapnil Biswas", 3, "chat:Asha"]);
  assert.deepEqual(m[0].messages.map((x) => [x.sent, x.text]), [[false, "fine"], [true, "okay done"], [false, "Is it available?"]]);
  assert.deepEqual(m[0].unread, [1], "only unread received messages count as unread");
  assert.equal(chatPerson({ title: "Message sent to Dr. Rao" }), "Dr. Rao");
  assert.equal(chatPerson({ title: "odd" }), "Someone");
});

test("one person's chat shows once, under the day of the latest message", async () => {
  const { groupNotifications, mergeChats } = await import("../../lib/dash/notifications.js");
  const now = Date.parse("2026-12-09T12:00:00Z");
  const u = "/dashboard/messages?t=1";
  const list = [
    { id: 1, kind: "message", title: "New message from Swapnil Biswas", url: u, created_at: "2026-12-09T10:51:00Z", read_at: null },
    { id: 2, kind: "exam_notice", title: "Exam", url: "/dashboard/exams", created_at: "2026-12-08T08:30:00Z" },
    { id: 3, kind: "message", title: "New message from Swapnil Biswas", url: u, created_at: "2026-12-08T11:39:00Z", read_at: "x" },
    { id: 4, kind: "message_sent", title: "Message sent to Swapnil Biswas", url: u, created_at: "2026-12-08T11:39:00Z", read_at: "x" },
  ];
  const g = groupNotifications(mergeChats(list), now);
  assert.deepEqual(g.map((x) => [x.label, x.list.map((n) => (n.thread ? `chat:${n.name}:${n.messages.length}` : n.id))]),
    [["Today", ["chat:Swapnil Biswas:3"]], ["Yesterday", [2]]]);
});
