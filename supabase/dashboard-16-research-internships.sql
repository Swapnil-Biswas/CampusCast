-- Research opportunities and internships: posts with draft / publish. Safe to re-run.
-- Run after setup.sql and dashboard-1-engine.sql (is_admin, is_verified, club_admins).
--
--   * Research: faculty (profiles.person_type = 'faculty') and admins post. Only the author and admins see drafts.
--   * Internships: admins and club admins (the organisers) post. Only the author and admins see drafts.
--   * Students (verified) see published posts only. Nothing is published unless the author publishes it:
--     a post starts as a draft, and a published post must have every required field filled in.
--   * Links must be https. Deadlines are calendar dates (Indian time); the app decides whether one has passed.

-- Connect profiles (dashboard-9) and mentorship (dashboard-15) add this column too; it is safe to add it here as well.
alter table public.profiles add column if not exists person_type text not null default 'student';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_person_type_check') then
    alter table public.profiles add constraint profiles_person_type_check check (person_type in ('student', 'faculty'));
  end if;
end $$;

-- ============================================================
-- 1. Tables
-- ============================================================
create table if not exists public.research_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'draft',
  title text,
  field text,
  description text,
  mentor_name text,
  how_to_apply text,
  deadline date,
  link text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.internships (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'draft',
  title text,                      -- the role
  organiser text,                  -- the company, or the club / office offering it
  description text,                -- what the intern will do
  stipend_amount numeric(10, 2),   -- rupees per month. Null = not stated, 0 = unpaid
  stipend_note text,
  duration text,                   -- as written, for example '6 weeks' or 'Jan to Jun 2027'
  work_mode text,                  -- onsite / remote / hybrid
  location text,                   -- city or venue; not needed for remote roles
  eligibility text,
  deadline date,
  how_to_apply text,
  link text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================
-- 2. Rules on the data (added only once, so the file can be re-run)
-- ============================================================
do $$
declare c record;
begin
  for c in select * from (values
    ('research_posts', 'research_status_check', $c$check (status in ('draft', 'published'))$c$),
    ('research_posts', 'research_text_check', $c$check (char_length(title) between 3 and 160 and char_length(field) between 2 and 80 and char_length(description) <= 4000 and char_length(mentor_name) <= 120 and char_length(how_to_apply) <= 2000)$c$),
    ('research_posts', 'research_link_check', $c$check (link is null or (link ~* '^https://[^[:space:]]+$' and char_length(link) <= 500))$c$),
    ('research_posts', 'research_published_complete_check', $c$check (status = 'draft' or (title is not null and field is not null and description is not null and mentor_name is not null and how_to_apply is not null and deadline is not null and published_at is not null))$c$),
    ('internships', 'internships_status_check', $c$check (status in ('draft', 'published'))$c$),
    ('internships', 'internships_work_mode_check', $c$check (work_mode is null or work_mode in ('onsite', 'remote', 'hybrid'))$c$),
    ('internships', 'internships_text_check', $c$check (char_length(title) between 3 and 160 and char_length(organiser) between 2 and 160 and char_length(description) <= 4000 and char_length(stipend_note) <= 200 and char_length(duration) <= 80 and char_length(location) <= 160 and char_length(eligibility) <= 1000 and char_length(how_to_apply) <= 2000)$c$),
    ('internships', 'internships_stipend_check', $c$check (stipend_amount is null or (stipend_amount >= 0 and stipend_amount <= 10000000))$c$),
    ('internships', 'internships_link_check', $c$check (link is null or (link ~* '^https://[^[:space:]]+$' and char_length(link) <= 500))$c$),
    ('internships', 'internships_published_complete_check', $c$check (status = 'draft' or (title is not null and organiser is not null and description is not null and duration is not null and work_mode is not null and (work_mode = 'remote' or location is not null) and deadline is not null and how_to_apply is not null and published_at is not null))$c$)
  ) as t(tbl, name, body)
  loop
    if not exists (select 1 from pg_constraint where conname = c.name and conrelid = format('public.%I', c.tbl)::regclass) then
      execute format('alter table public.%I add constraint %I %s', c.tbl, c.name, c.body);
    end if;
  end loop;
end $$;

-- ============================================================
-- 3. Who may post
-- ============================================================
-- Research: an admin, or a verified faculty member.
create or replace function public.can_post_research() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_verified() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.person_type = 'faculty'))
$$;
grant execute on function public.can_post_research() to authenticated;

-- Internships: an admin (staff), or a verified club admin (an organiser).
create or replace function public.can_post_internships() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_verified() and exists (
    select 1 from public.club_admins c where c.user_id = auth.uid()))
$$;
grant execute on function public.can_post_internships() to authenticated;

-- ============================================================
-- 4. Row-level security
-- ============================================================
alter table public.research_posts enable row level security;
alter table public.internships enable row level security;
revoke all on public.research_posts from anon;
revoke all on public.internships from anon;
grant select, insert, update, delete on public.research_posts to authenticated;
grant select, insert, update, delete on public.internships to authenticated;

-- Research
drop policy if exists "Read research posts" on public.research_posts;
create policy "Read research posts" on public.research_posts for select to authenticated using (
  (status = 'published' and public.is_verified()) or author_id = auth.uid() or public.is_admin());
drop policy if exists "Create research posts" on public.research_posts;
create policy "Create research posts" on public.research_posts for insert to authenticated with check (
  author_id = auth.uid() and public.can_post_research());
drop policy if exists "Edit research posts" on public.research_posts;
create policy "Edit research posts" on public.research_posts for update to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.can_post_research()))
  with check (public.is_admin() or (author_id = auth.uid() and public.can_post_research()));
drop policy if exists "Delete research posts" on public.research_posts;
create policy "Delete research posts" on public.research_posts for delete to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.can_post_research()));

-- Internships
drop policy if exists "Read internships" on public.internships;
create policy "Read internships" on public.internships for select to authenticated using (
  (status = 'published' and public.is_verified()) or author_id = auth.uid() or public.is_admin());
drop policy if exists "Create internships" on public.internships;
create policy "Create internships" on public.internships for insert to authenticated with check (
  author_id = auth.uid() and public.can_post_internships());
drop policy if exists "Edit internships" on public.internships;
create policy "Edit internships" on public.internships for update to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.can_post_internships()))
  with check (public.is_admin() or (author_id = auth.uid() and public.can_post_internships()));
drop policy if exists "Delete internships" on public.internships;
create policy "Delete internships" on public.internships for delete to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.can_post_internships()));
