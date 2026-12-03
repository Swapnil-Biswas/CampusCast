// A notice when someone messages you (dashboard-22). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage22.mjs dashboard-15-mentorship.sql dashboard-18-chat.sql dashboard-22-message-alerts.sql
import fs from "node:fs";
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 22: message notices", async (t) => {
  const send = async (who, thread, body) => {
    const r = await t.as(who, "insert into public.direct_messages (thread_id, body) values ($1, $2)", [thread, body]);
    t.check(`message sent (${body.slice(0, 12)})`, !r.error, r.error);
  };
  const notices = async (who, thread) => (await t.admin("select id, title, body, url, read_at from public.notifications where user_id = $1 and kind = 'message' and ref_id = $2 order by created_at", [who, thread])).rows;

  const a = await t.user("sender", {});
  const b = await t.user("reader", {});
  const c = await t.user("outsider", {});
  const thread = (await t.as(a, "select public.open_direct_thread($1) id", [b])).rows[0].id;

  await send(a, thread, "Hi, which DSA book?");
  let n = await notices(b, thread);
  t.check("the other person gets one notice", n.length === 1, JSON.stringify(n));
  t.check("the notice names the sender and links to the thread", n[0] && n[0].title === "New message from Test sender" && n[0].url === `/dashboard/messages?t=${thread}`);
  t.check("the notice shows the message", n[0] && n[0].body === "Hi, which DSA book?");
  t.check("the sender gets no notice for their own message", (await notices(a, thread)).length === 0);
  t.check("an outsider gets no notice", (await notices(c, thread)).length === 0);

  await send(a, thread, "Are you there?");
  n = await notices(b, thread);
  t.check("a second message updates the same unread notice", n.length === 1 && n[0].body === "Are you there?");

  await t.admin("update public.notifications set read_at = now() where user_id = $1 and ref_id = $2", [b, thread]);
  await send(a, thread, "Still around?");
  n = await notices(b, thread);
  t.check("after reading, the next message adds a new notice", n.length === 2 && n[0].read_at !== null && n[1].read_at === null);

  const sql = fs.readFileSync(new URL("../dashboard-22-message-alerts.sql", import.meta.url), "utf8");
  const again = await t.admin(sql).then(() => null, (e) => e.message);
  t.check("dashboard-22 can be run again", !again, again);
});
