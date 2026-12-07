-- Access fixes. Safe to run more than once.

-- 1. A notice attachment can be opened only by someone who can see a notice or exam entry that uses it
--    (or by its uploader, or an admin). The EXISTS checks run under the caller's own row-level rules,
--    so audience, drafts, scheduling and expiry are decided in one place.
drop policy if exists "Verified read notice files" on storage.objects;
create policy "Verified read notice files" on storage.objects for select to authenticated
  using (
    bucket_id = 'announcement-files' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or (public.is_verified() and (
        exists (select 1 from public.announcements a
                where a.attachments @> jsonb_build_array(jsonb_build_object('path', objects.name)))
        or exists (select 1 from public.exams e where e.file ->> 'path' = objects.name)
      ))
    )
  );

-- 2. Only a super-admin can approve or reject the ID of an admin.
create or replace function public.review_verification(p_user uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot review your own verification.'; end if;
  if exists (select 1 from public.profiles where id = p_user and role in ('admin', 'super_admin')) and not public.is_super_admin() then
    raise exception 'Only a super-admin can review the ID of an admin.' using errcode = '42501';
  end if;
  update public.profiles set
    status = case when p_approve then 'verified' else 'rejected' end,
    review_note = case when p_approve then null else nullif(trim(coalesce(p_note, '')), '') end,
    reviewed_at = now()
  where id = p_user and status in ('pending', 'rejected', 'verified');
  if not found then raise exception 'That student has no submission to review.'; end if;
  perform public.log_audit(case when p_approve then 'verification.approved' else 'verification.rejected' end, 'profile', p_user::text, jsonb_build_object('note', p_note));
  insert into public.notifications (user_id, kind, title, body, url, urgency)
  values (p_user, 'verification',
          case when p_approve then 'Your student ID was approved' else 'Your student ID needs another try' end,
          case when p_approve then 'Welcome to CampusCast. Your feed is ready.' else coalesce(nullif(trim(p_note), ''), 'Please submit a clearer photo.') end,
          '/dashboard', case when p_approve then 3 else 1 end);
end $$;
revoke execute on function public.review_verification(uuid, boolean, text) from public, anon;
grant execute on function public.review_verification(uuid, boolean, text) to authenticated;
