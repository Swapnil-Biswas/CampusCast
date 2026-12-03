-- Every verified fourth-year student is a mentor, without filling in the mentor form. Safe to re-run.
-- Run after dashboard-15-mentorship.sql. If dashboard-15 is ever run again, run this file again after it.
--
--   * The mentor form (domains, bio, availability) is now optional. It only adds details to a listing.
--   * A fourth year can pause their listing by setting active to false on their mentor profile.
--     Suspension by an admin still hides them, as before.
--   * A mentee asks a mentor from the listing as before. The 3-student limit and the 2-request limit do not change.

-- Directory: every fourth year who is listed, with the mentor form's details if they filled it in.
create or replace function public.mentor_directory() returns table (user_id uuid, full_name text, branch text, year smallint, domains text[], bio text, availability text, avg_rating numeric, sessions integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.branch, public.study_year(p.id)::smallint, coalesce(m.domains, '{}'), m.bio, m.availability,
         (select round(avg(s.rating)::numeric, 1) from public.mentor_sessions s join public.mentor_requests r on r.id = s.request_id where r.mentor_id = p.id and s.rating is not null),
         (select count(*)::integer from public.mentor_sessions s join public.mentor_requests r on r.id = s.request_id where r.mentor_id = p.id and s.status = 'done')
  from public.profiles p left join public.mentor_profiles m on m.user_id = p.id
  where public.is_verified() and coalesce(m.active, true) and public.mentor_listed(p.id) and not public.is_blocked_pair(p.id, auth.uid())
$$;
grant execute on function public.mentor_directory() to authenticated;

-- Free places for each listed mentor (three students at a time).
create or replace function public.mentor_slots() returns table (user_id uuid, free integer)
language sql stable security definer set search_path = public as $$
  select p.id, greatest(0, 3 - (select count(*)::integer from public.mentor_requests r where r.mentor_id = p.id and r.status = 'accepted'))
  from public.profiles p left join public.mentor_profiles m on m.user_id = p.id
  where public.is_verified() and coalesce(m.active, true) and public.mentor_listed(p.id)
$$;
revoke execute on function public.mentor_slots() from public, anon;
grant execute on function public.mentor_slots() to authenticated;

-- Asking: a fourth year counts as a mentor whether or not they filled in the mentor form.
create or replace function public.request_mentor(p_mentor uuid, p_topic text, p_message text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_verified() then raise exception 'Verify your student ID first.' using errcode = '42501'; end if;
  if p_mentor = auth.uid() then raise exception 'You cannot mentor yourself.'; end if;
  if not public.mentee_eligible(auth.uid()) then raise exception 'Mentoring is for first to third year students.' using errcode = '42501'; end if;
  perform public.mentor_tidy();
  if not public.mentor_listed(p_mentor) or exists (select 1 from public.mentor_profiles where user_id = p_mentor and not active) then
    raise exception 'This mentor is not taking requests.';
  end if;
  if public.is_blocked_pair(p_mentor, auth.uid()) then raise exception 'You cannot contact this mentor.' using errcode = '42501'; end if;
  if (select count(*) from public.mentor_requests where mentor_id = p_mentor and status = 'accepted') >= 3 then
    raise exception 'This mentor already has 3 students. Try another mentor.';
  end if;
  perform pg_advisory_xact_lock(hashtext('mentee:' || auth.uid()::text));
  if exists (select 1 from public.mentor_requests where mentor_id = p_mentor and mentee_id = auth.uid() and status in ('pending', 'accepted')) then
    raise exception 'You already have an open request with this mentor.';
  end if;
  if (select count(*) from public.mentor_requests where mentee_id = auth.uid() and status in ('pending', 'accepted')) >= 2 then
    raise exception 'You can have 2 open requests at a time. End or withdraw one first.';
  end if;
  insert into public.mentor_requests (mentor_id, mentee_id, topic, message)
  values (p_mentor, auth.uid(), left(trim(p_topic), 140), left(trim(coalesce(p_message, '')), 500));
  insert into public.notifications (user_id, kind, title, body, url, urgency)
  values (p_mentor, 'mentor', 'New mentorship request', left(p_topic, 140), '/dashboard/mentors?tab=requests', 2);
end $$;
grant execute on function public.request_mentor(uuid, text, text) to authenticated;
