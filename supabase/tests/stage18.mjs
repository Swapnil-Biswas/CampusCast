// Direct messages between verified students (dashboard-18). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage18.mjs dashboard-18-chat.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 18: direct messages", async (t) => {
  const ok = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !r.error, r.error); return r; };
  const no = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !!r.error || r.rows.length === 0, JSON.stringify(r.rows)); };
  const one = async (sql, params) => (await t.admin(sql, params)).rows[0];
  const count = async (who, sql, params) => { const r = await t.as(who, sql, params); return r.error ? -1 : r.rows.length; };

  // Two students in different years, a fourth year, a faculty member, an unverified sign-up, and an outsider.
  const y1 = await t.user("first", { year: 1 });
  const y3 = await t.user("third", { year: 3 });
  const m4 = await t.user("fourth", { year: 4 });
  const fac = await t.user("faculty", {});
  await t.admin("update public.profiles set person_type = 'faculty' where id = $1", [fac]);
  const pending = await t.user("pending", { status: "pending" });
  const out = await t.user("outsider", { year: 2 });

  // --- who may open a thread ---
  const thread = (await ok("first year opens a chat with a fourth year", y1, "select public.open_direct_thread($1) id", [m4])).rows[0].id;
  t.check("a thread id comes back", !!thread);
  t.check("opening again gives the same thread", (await t.as(m4, "select public.open_direct_thread($1) id", [y1])).rows[0].id === thread);
  t.check("both sides store one row for the pair", (await one("select count(*)::int n from public.direct_threads where low_id in ($1,$2) and high_id in ($1,$2)", [y1, m4])).n === 1);
  await ok("any year may message any other year", y3, "select public.open_direct_thread($1) id", [y1]);
  await ok("students may message faculty", y1, "select public.open_direct_thread($1) id", [fac]);
  await no("nobody messages themselves", y1, "select public.open_direct_thread($1) id", [y1]);
  await no("an unverified person cannot open a chat", pending, "select public.open_direct_thread($1) id", [y1]);
  await no("nobody opens a chat with an unverified person", y1, "select public.open_direct_thread($1) id", [pending]);
  await no("a missing person is refused", y1, "select public.open_direct_thread(gen_random_uuid()) id");

  // --- sending and reading ---
  await ok("first year sends a message", y1, "insert into public.direct_messages (thread_id, body) values ($1, 'Hi, which DSA book?')", [thread]);
  await ok("fourth year replies", m4, "insert into public.direct_messages (thread_id, body) values ($1, 'The one from the library')", [thread]);
  t.check("both sides read both messages", (await count(y1, "select * from public.direct_messages where thread_id = $1", [thread])) === 2 && (await count(m4, "select * from public.direct_messages where thread_id = $1", [thread])) === 2);
  await no("an outsider cannot read the thread", out, "select * from public.direct_messages where thread_id = $1", [thread]);
  await no("an outsider cannot write in the thread", out, "insert into public.direct_messages (thread_id, body) values ($1, 'hello')", [thread]);
  await no("nobody can send as someone else", y1, "insert into public.direct_messages (thread_id, sender_id, body) values ($1, $2, 'spoof')", [thread, m4]);
  await no("an empty message is refused", y1, "insert into public.direct_messages (thread_id, body) values ($1, '')", [thread]);
  await no("a message over 1000 characters is refused", y1, "insert into public.direct_messages (thread_id, body) values ($1, $2)", [thread, "x".repeat(1001)]);
  await ok("1000 characters is fine", y1, "insert into public.direct_messages (thread_id, body) values ($1, $2)", [thread, "x".repeat(1000)]);
  await no("unverified person cannot write", pending, "insert into public.direct_messages (thread_id, body) values ($1, 'hi')", [thread]);
  await no("threads cannot be written directly", y1, "insert into public.direct_threads (low_id, high_id) values ($1, $2)", [y3, out]);

  // --- listing ---
  const mine = (await t.as(y1, "select * from public.my_direct_threads()")).rows;
  t.check("the list shows the thread with the other person", mine.some((r) => r.thread_id === thread && r.other_id === m4 && r.last_body !== null));
  t.check("the outsider sees no threads with them", !(await t.as(out, "select * from public.my_direct_threads()")).rows.some((r) => r.thread_id === thread));

  // --- blocking ends the conversation both ways ---
  await ok("fourth year blocks the first year", m4, "insert into public.blocks (blocker, blocked) values ($1, $2)", [m4, y1]);
  t.check("blocked thread is hidden from the first year", (await count(y1, "select * from public.direct_messages where thread_id = $1", [thread])) === 0);
  t.check("blocked thread is hidden from the blocker", (await count(m4, "select * from public.direct_threads where id = $1", [thread])) === 0);
  await no("blocked pair cannot send", y1, "insert into public.direct_messages (thread_id, body) values ($1, 'still there?')", [thread]);
  await no("blocked pair cannot open a new thread", y1, "select public.open_direct_thread($1) id", [m4]);
  t.check("the list drops the blocked thread", !(await t.as(y1, "select * from public.my_direct_threads()")).rows.some((r) => r.thread_id === thread));

  // --- re-running ---
  const sql = fs.readFileSync(new URL("../dashboard-18-chat.sql", import.meta.url), "utf8");
  const again = await t.admin(sql).then(() => null, (e) => e.message);
  t.check("dashboard-18 can be run again", !again, again);
});
