-- Read the year of study from both BMSIT student email formats. Safe to re-run.
-- Run after dashboard-15-mentorship.sql. If dashboard-15 is ever run again, run this file again after it.
--
--   * Current format:  25ug1byai282@bmsit.in  (batch 2025, undergraduate)
--   * Older format:    1by23cs238@bmsit.in    (batch 2023, undergraduate; the batch is the two digits after "1by")
--   * Postgraduate emails are still not read: a super-admin sets their year by hand.

create or replace function public.study_year(p_uid uuid) returns integer
language plpgsql stable security definer set search_path = public as $$
declare p record; mail text; b integer; y integer;
begin
  select status, person_type, study_batch into p from public.profiles where id = p_uid;
  if not found or p.status <> 'verified' or p.person_type <> 'student' then return null; end if;
  select lower(email) into mail from auth.users where id = p_uid;
  if mail ~ '^[0-9]{2}pg1by[a-z]{2}[0-9]{3}@bmsit\.in$' then return null; end if;
  b := coalesce(p.study_batch,
                case when mail ~ '^[0-9]{2}ug1by[a-z]{2}[0-9]{3}@bmsit\.in$' then 2000 + left(mail, 2)::integer
                     when mail ~ '^1by[0-9]{2}[a-z]{2}[0-9]{3}@bmsit\.in$' then 2000 + substring(mail from 4 for 2)::integer end);
  y := public.academic_start_year() - b + 1;
  return case when y >= 1 then y end;
end $$;
revoke execute on function public.study_year(uuid) from public, anon, authenticated;
