import { run } from "../../scripts/rls-harness.mjs";

const AIML = "AI & Machine Learning", CSE = "Computer Science & Engineering";

await run("Stage 36: deleting exam notices", async (t) => {
  const sup = await t.user("super", { role: "super_admin", branch: CSE });
  const upA = await t.user("upA", { role: "admin", branch: AIML });        // uploads for AI & ML
  const hodA = await t.user("hodA", { role: "admin", branch: AIML });      // approves for AI & ML
  const upC = await t.user("upC", { role: "admin", branch: CSE });         // uploads for CSE only
  const stu = await t.user("stu", { branch: AIML, year: 1 });
  await t.admin("update public.profiles set admin_depts = $2 where id = $1", [upA, [AIML]]);
  await t.admin("update public.profiles set approver_depts = $2 where id = $1", [hodA, [AIML]]);
  await t.admin("update public.profiles set admin_depts = $2 where id = $1", [upC, [CSE]]);

  // A published notice with an exam, a document, an extraction and an approval, as the live data had.
  const make = async (status = "published", depts = [AIML]) => {
    await t.admin("select set_config('request.jwt.claim.sub', '', true)");   // write the fixture as the database console
    const n = (await t.admin(`insert into public.exam_notices (notice_type, category, title, audience_depts, semesters, status, created_by, published_at)
      values ('timetable', 'ia2', 'IA 2 timetable', $1, '{3}', $2, $3, now()) returning id`, [depts, status, upA])).rows[0].id;
    await t.admin(`insert into public.exam_timetable_entries (notice_id, department, semester, category, subject_name, exam_date, start_time)
      values ($1, $2, 3, 'ia2', 'Object Oriented Programming using Java', current_date + 1, '09:30')`, [n, depts[0]]);
    const d = (await t.admin(`insert into public.exam_documents (notice_id, storage_path, original_filename, mime_type, size_bytes, sha256, uploaded_by)
      values ($1, $2, 'ia2.pdf', 'application/pdf', 100, $3, $4) returning id`, [n, `${upA}/${crypto.randomUUID()}.pdf`, "a".repeat(64), upA])).rows[0].id;
    await t.admin("insert into public.exam_extractions (document_id, status) values ($1, 'completed')", [d]);
    await t.admin("insert into public.exam_approvals (notice_id, action, from_status, to_status, actor) values ($1, 'publish', 'approved', 'published', $2)", [n, sup]);
    return n;
  };
  const del = (u, id) => t.as(u, "select public.exam_notice_delete($1) as paths", [id]);
  const left = async (id) => {
    const q = (sql) => t.admin(sql, [id]).then((r) => Number(r.rows[0].c));
    return {
      notice: await q("select count(*) c from public.exam_notices where id = $1"),
      exams: await q("select count(*) c from public.exam_timetable_entries where notice_id = $1"),
      docs: await q("select count(*) c from public.exam_documents where notice_id = $1"),
      history: await q("select count(*) c from public.exam_approvals where notice_id = $1"),
    };
  };

  const n1 = await make();
  t.check("a student cannot delete", !!(await del(stu, n1)).error);
  t.check("another department's admin cannot delete", !!(await del(upC, n1)).error);
  t.check("a refused delete leaves everything", JSON.stringify(await left(n1)) === JSON.stringify({ notice: 1, exams: 1, docs: 1, history: 1 }));

  const r1 = await del(upA, n1);
  t.check("the department's uploader deletes a published notice", !r1.error, r1.error);
  t.check("it returns the stored file to remove", r1.rows?.[0]?.paths?.length === 1 && r1.rows[0].paths[0].startsWith(`${upA}/`), JSON.stringify(r1.rows));
  t.check("its exams, document and history are gone", JSON.stringify(await left(n1)) === JSON.stringify({ notice: 0, exams: 0, docs: 0, history: 0 }));
  const audit = (await t.admin("select detail from public.audit_log where action = 'exam.delete' and target_id = $1", [n1])).rows;
  t.check("the delete is written to the audit log", audit.length === 1 && audit[0].detail.status === "published" && audit[0].detail.exams === 1, JSON.stringify(audit));

  const n2 = await make("archived");
  t.check("the head of department deletes an archived notice", !(await del(hodA, n2)).error && (await left(n2)).notice === 0);

  const n3 = await make("approved", [AIML, CSE]);
  t.check("a notice for two departments needs both", !!(await del(upA, n3)).error && (await left(n3)).notice === 1);
  t.check("a super admin deletes any notice", !(await del(sup, n3)).error && (await left(n3)).notice === 0);

  t.check("a missing notice says so", /not found/.test(String((await del(sup, crypto.randomUUID())).error || "")));
});
