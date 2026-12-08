-- Stage 38: faculty sign up themselves. Safe to re-run.
-- Run after setup.sql, dashboard-1, dashboard-9 (person_type) and dashboard-37 (mobile numbers).
--
-- A faculty member gives their name, college email, department, mobile number and a photo of their staff ID card,
-- confirms the email with the code, and waits for an admin to approve them, as students do. They are marked as
-- faculty straight away, but like everyone they see nothing until approved. They have no year, batch or USN.

drop function if exists public.submit_faculty_verification(text, text);
create or replace function public.submit_faculty_verification(p_full_name text, p_branch text, p_id_card_front text) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  addr text;
  current_status text;
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  select email into addr from auth.users where id = uid;
  if not public.is_college_email(addr) then raise exception 'Only college email accounts can be verified.'; end if;
  if coalesce(trim(p_full_name), '') = '' or coalesce(trim(p_branch), '') = '' then
    raise exception 'Name and department are required.';
  end if;
  -- The ID card file must sit in the person's own folder, as for students.
  if p_id_card_front is null or split_part(p_id_card_front, '/', 1) <> uid::text then
    raise exception 'Invalid ID card upload.';
  end if;
  select status into current_status from public.profiles where id = uid;
  if current_status = 'verified' then raise exception 'Your profile is already verified.'; end if;

  insert into public.profiles (id, email, full_name, branch, year, batch, usn, id_card_front, id_card_back, person_type, status, review_note, submitted_at)
  values (uid, addr, trim(p_full_name), trim(p_branch), null, null, null, p_id_card_front, null, 'faculty', 'pending', null, now())
  on conflict (id) do update set
    full_name = excluded.full_name, branch = excluded.branch, year = null, batch = null, usn = null,
    id_card_front = excluded.id_card_front, id_card_back = null, person_type = 'faculty',
    status = 'pending', review_note = null, submitted_at = now(), reviewed_at = null;
  perform public.log_audit('verification.faculty_submitted', 'profile', uid::text, jsonb_build_object('department', trim(p_branch)));
end $$;
revoke execute on function public.submit_faculty_verification(text, text, text) from public, anon;
grant execute on function public.submit_faculty_verification(text, text, text) to authenticated;

-- The approval notice now speaks to faculty as well as students. Everything else is as in dashboard-1.
create or replace function public.review_verification(p_user uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare is_faculty boolean;
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot review your own verification.'; end if;
  update public.profiles set
    status = case when p_approve then 'verified' else 'rejected' end,
    review_note = case when p_approve then null else nullif(trim(coalesce(p_note, '')), '') end,
    reviewed_at = now()
  where id = p_user and status in ('pending', 'rejected', 'verified')
  returning person_type = 'faculty' into is_faculty;
  if not found then raise exception 'That person has no submission to review.'; end if;
  perform public.log_audit(case when p_approve then 'verification.approved' else 'verification.rejected' end, 'profile', p_user::text, jsonb_build_object('note', p_note));
  insert into public.notifications (user_id, kind, title, body, url, urgency)
  values (p_user, 'verification',
          case when p_approve then (case when is_faculty then 'Your faculty account was approved' else 'Your student ID was approved' end)
               else (case when is_faculty then 'Your faculty account needs another look' else 'Your student ID needs another try' end) end,
          case when p_approve then 'Welcome to CampusCast. Your feed is ready.'
               else coalesce(nullif(trim(p_note), ''), 'Please submit a clearer photo.') end,
          '/dashboard', case when p_approve then 3 else 1 end);
end $$;
grant execute on function public.review_verification(uuid, boolean, text) to authenticated;
