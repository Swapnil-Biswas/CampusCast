// Notice file access and admin review rules (dashboard-31). Offline:
//   node supabase/tests/runtest.mjs supabase/tests/stage31.mjs dashboard-31-file-and-review-access.sql
import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 31: notice files and admin review", async (t) => {
  const sup = await t.user("sup", { role: "super_admin", status: "verified", year: 3 });
  const adm = await t.user("adm", { role: "admin", status: "verified", year: 3 });
  const adm2 = await t.user("adm2", { role: "admin", status: "verified", year: 3 });
  const first = await t.user("first", { status: "verified", year: 1 });
  const fourth = await t.user("fourth", { status: "verified", year: 4 });
  const waiting = await t.user("waiting", { status: "pending", year: 4 });

  const notice = async (name, status, publishAt = "now()") => {
    const path = `${adm}/zz-test-${name}.pdf`;
    await t.admin("insert into storage.objects (bucket_id, name, owner) values ('announcement-files', $1, $2)", [path, adm]);
    if (status) await t.admin(`insert into public.announcements (author_id, title, body, status, publish_at, audience_years, attachments)
      values ($1, 'zz-test', 'x', $2, ${publishAt}, array[4]::smallint[], $3)`, [adm, status, JSON.stringify([{ name, path }])]);
    return path;
  };
  const live = await notice("live", "live");
  const draft = await notice("draft", "draft");
  const later = await notice("later", "scheduled", "now() + interval '1 day'");
  const loose = await notice("loose", null);
  const exam = `${adm}/zz-test-exam.pdf`;
  await t.admin("insert into storage.objects (bucket_id, name, owner) values ('announcement-files', $1, $2)", [exam, adm]);
  await t.admin("insert into public.exams (kind, title, file) values ('timetable', 'zz-test exam', $1)", [JSON.stringify({ path: exam })]);

  const sees = async (who, path) => (await t.as(who, "select name from storage.objects where bucket_id = 'announcement-files' and name = $1", [path])).rows?.length === 1;
  t.check("the intended year opens a live notice's file", await sees(fourth, live));
  t.check("another year cannot", !(await sees(first, live)));
  t.check("nobody opens a draft's file", !(await sees(fourth, draft)));
  t.check("or a scheduled one early", !(await sees(fourth, later)));
  t.check("or a file no notice uses", !(await sees(fourth, loose)));
  t.check("an unverified account gets nothing", !(await sees(waiting, live)));
  t.check("an exam file still opens", await sees(first, exam));
  t.check("the uploader keeps access", await sees(adm, loose));
  t.check("another admin has access", await sees(adm2, draft));

  const review = (who, target, ok) => t.as(who, "select public.review_verification($1, $2, 'zz-test')", [target, ok]);
  t.check("an admin cannot reject a super-admin", !!(await review(adm, sup, false)).error);
  t.check("or another admin", !!(await review(adm, adm2, false)).error);
  t.check("an admin still reviews students", !(await review(adm, waiting, true)).error);
  t.check("a super-admin reviews admins", !(await review(sup, adm2, true)).error);
  t.check("a student cannot review", !!(await review(first, fourth, false)).error);
});
