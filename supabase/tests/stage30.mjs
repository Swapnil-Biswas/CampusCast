// Home board rules (dashboard-30). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage30.mjs dashboard-30-home-layout.sql
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 30: home board", async (t) => {
  const a = await t.user("asha");
  const b = await t.user("bala");
  const save = "insert into public.home_layouts (user_id, layout) values ($1, $2) on conflict (user_id) do update set layout = excluded.layout";
  const board = JSON.stringify([{ id: "today", x: 0, y: 0, w: 4, h: 7 }]);
  const ok = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !r.error, r.error); };
  const no = async (label, who, sql, params) => { const r = await t.as(who, sql, params); t.check(label, !!r.error || r.rowCount === 0, JSON.stringify(r.rows ?? r.error)); };

  await ok("a student saves their board", a, save, [a, board]);
  await ok("and saves it again", a, save, [a, "[]"]);
  await no("another student cannot read it", b, "select * from public.home_layouts where user_id = $1", [a]);
  await no("or change it", b, "update public.home_layouts set layout = '[]' where user_id = $1", [a]);
  await no("or create one in someone else's name", b, save, [a, board]);
  await no("a board must be a list", b, save, [b, JSON.stringify({ id: "today" })]);
  await no("a huge board is refused", b, save, [b, JSON.stringify([{ id: "x".repeat(5000) }])]);
});
