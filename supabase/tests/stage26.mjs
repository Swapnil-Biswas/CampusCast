// Reported chat messages and the daily digest (dashboard-26). Offline: npm run test:chat-fixes-db
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 26: chat reports and digest", async (t) => {
  const a = await t.user("writer", {});
  const b = await t.user("reporter", {});
  const c = await t.user("outsider", {});
  const admin = await t.user("admin", { role: "admin" });
  const thread = (await t.as(a, "select public.open_direct_thread($1) id", [b])).rows[0].id;
  const send = async (body) => (await t.as(a, "insert into public.direct_messages (thread_id, body) values ($1, $2) returning id", [thread, body])).rows[0].id;
  const report = (who, ref) => t.as(who, "insert into public.reports (reporter, kind, ref_id, reason) values ($1, 'message', $2, 'rude message')", [who, ref]);
  const queue = async () => (await t.as(admin, "select * from public.report_queue()")).rows || [];
  const exists = async (id) => (await t.admin("select 1 from public.direct_messages where id = $1", [id])).rows.length === 1;

  // --- the digest ---
  const bad = await send("something rude");
  await t.admin("select public.build_digests()");
  const digests = async (who) => (await t.admin("select body from public.outbox where user_id = $1 and kind = 'digest'", [who])).rows;
  t.check("a chat alone sends the receiver no digest", (await digests(b)).length === 0);
  t.check("a chat alone sends the sender no digest", (await digests(a)).length === 0);
  await t.admin("insert into public.notifications (user_id, kind, title, body, url, urgency) values ($1, 'notice', 'Library hours', 'x', '/dashboard', 2)", [b]);
  await t.admin("select public.build_digests()");
  const d = await digests(b);
  t.check("other notices still reach the digest, without the chat", d.length === 1 && d[0].body === "- Library hours", JSON.stringify(d));

  // --- a report from someone in the chat ---
  t.check("the receiver can report the message", !(await report(b, bad)).error);
  let q = await queue();
  t.check("the admin sees the text", q[0]?.preview === "something rude", JSON.stringify(q));
  t.check("the admin sees the sender", q[0]?.owner_name === "Test writer", JSON.stringify(q));
  t.check("a student sees no queue", ((await t.as(b, "select * from public.report_queue()")).rows || []).length === 0);
  const refused = await t.as(b, "select public.resolve_report($1, true)", [q[0].id]);
  t.check("a student cannot resolve it", !!refused.error);
  const done = await t.as(admin, "select public.resolve_report($1, true)", [q[0].id]);
  t.check("the admin can remove it", !done.error, done.error);
  t.check("the message is gone", !(await exists(bad)));
  const quotes = (await t.admin("select body from public.notifications where ref_id = $1", [thread])).rows;
  t.check("the notices no longer quote it", quotes.length === 2 && quotes.every((n) => n.body === "Message removed by an admin"), JSON.stringify(quotes));

  // --- keeping a message ---
  const fine = await send("see you at five");
  await report(b, fine);
  q = await queue();
  await t.as(admin, "select public.resolve_report($1, false)", [q[0].id]);
  t.check("dismissing keeps the message", await exists(fine));

  // --- a report from someone outside the chat ---
  const secret = await send("between the two of us");
  await report(c, secret);
  q = await queue();
  t.check("an outsider's report shows no text or sender", q.length === 1 && q[0].preview === null && q[0].owner_name === null, JSON.stringify(q));
  await t.as(admin, "select public.resolve_report($1, true)", [q[0].id]);
  t.check("and cannot remove the message", await exists(secret));

  // --- lost and found reports (dashboard-24) still show ---
  const def = (await t.admin("select pg_get_functiondef('public.report_queue()'::regprocedure) q, pg_get_functiondef('public.resolve_report(uuid, boolean, text)'::regprocedure) r")).rows[0];
  t.check("lost and found reports are still shown and removed", def.q.includes("found_items") && def.r.includes("found_items"));

  const sql = fs.readFileSync(new URL("../dashboard-26-chat-fixes.sql", import.meta.url), "utf8");
  const again = await t.admin(sql).then(() => null, (e) => e.message);
  t.check("dashboard-26 can be run again", !again, again);
});
