-- Stage 25: class routine per department, semester and section, and each student's section. Safe to re-run.
-- Run after dashboard-6 (it uses exam_semester). Students see only their own department and section.

-- ============================================================
-- Each student's section (chosen during verification, changeable from the calendar)
-- ============================================================
alter table public.profiles add column if not exists section text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_section_check') then
    alter table public.profiles add constraint profiles_section_check check (section is null or char_length(section) between 1 and 4);
  end if;
end $$;

-- Works while the ID check is still pending: the section is picked on the verification form.
create or replace function public.set_my_section(p_section text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  update public.profiles set section = nullif(upper(trim(coalesce(p_section, ''))), '') where id = auth.uid();
end $$;
grant execute on function public.set_my_section(text) to authenticated;

-- ============================================================
-- The routine: one row per class in a section, on one weekday
-- ============================================================
create table if not exists public.class_routine (
  id uuid primary key default gen_random_uuid(),
  department text not null,
  semester smallint not null check (semester between 1 and 8),
  section text not null check (char_length(section) between 1 and 4),
  day smallint not null check (day between 1 and 6),          -- 1 = Monday ... 6 = Saturday
  start_time time not null,
  end_time time not null,
  subject_code text,
  subject_name text not null check (char_length(subject_name) between 1 and 160),
  room text,
  teacher text,
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  unique (department, semester, section, day, start_time, subject_name)
);
alter table public.class_routine enable row level security;

-- A verified student sees the routine of their own department and section. Admins see and manage all of it.
drop policy if exists "Read own section routine" on public.class_routine;
create policy "Read own section routine" on public.class_routine for select to authenticated using (
  public.is_admin() or (
    public.is_verified()
    and department = (select p.branch from public.profiles p where p.id = auth.uid())
    and section = (select p.section from public.profiles p where p.id = auth.uid())));

drop policy if exists "Admins manage routine" on public.class_routine;
create policy "Admins manage routine" on public.class_routine for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
