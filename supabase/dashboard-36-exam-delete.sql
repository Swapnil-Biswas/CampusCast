-- Stage 36: let admins delete an exam notice themselves, at any stage. Safe to re-run.
-- Run after dashboard-6-exams.sql.
--
-- Before this, only a draft could be removed. Now whoever runs exams for ALL of a notice's departments can delete it
-- permanently: a department uploader (admin_depts), a head of department / cluster head (approver_depts) or a
-- super admin. Its exams, documents, readings, approval history and reminders go with it (on delete cascade).
-- The function returns the stored file paths; the app removes those files from the exam-pdfs bucket.
-- Every delete is written to the audit log.

create or replace function public.exam_notice_delete(p_id uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  n public.exam_notices%rowtype;
  paths text[];
  entries int;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only an admin can delete exam notices.' using errcode = '42501';
  end if;
  select * into n from public.exam_notices where id = p_id for update;
  if not found then raise exception 'That notice was not found.'; end if;
  if not (public.can_manage_exam_depts(n.audience_depts) or public.can_approve_exam_depts(n.audience_depts)) then
    raise exception 'You can only delete notices for departments you manage.' using errcode = '42501';
  end if;

  select coalesce(array_agg(storage_path), '{}') into paths
  from public.exam_documents where notice_id = p_id and deleted_at is null;
  select count(*) into entries from public.exam_timetable_entries where notice_id = p_id;

  delete from public.exam_notices where id = p_id;

  perform public.log_audit('exam.delete', 'exam_notice', p_id::text, jsonb_build_object(
    'title', n.title, 'status', n.status, 'departments', n.audience_depts, 'exams', entries, 'files', cardinality(paths)));
  return paths;
end $$;
revoke execute on function public.exam_notice_delete(uuid) from public, anon;
grant execute on function public.exam_notice_delete(uuid) to authenticated;
