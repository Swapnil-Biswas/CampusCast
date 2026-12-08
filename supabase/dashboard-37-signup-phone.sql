-- Stage 37: one-step sign-up keeps each student's mobile number. Safe to re-run.
-- Run after setup.sql.
--
-- Profiles can be read by other students (Connect, mentors), so the mobile number is NOT a profile column.
-- It lives in its own table that only the student and admins can read. It is written only through
-- set_my_phone(), which accepts an Indian mobile number and stores it as +91XXXXXXXXXX.

create table if not exists public.profile_contacts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  phone text not null check (phone ~ '^\+91[6-9][0-9]{9}$'),
  updated_at timestamptz not null default now()
);
alter table public.profile_contacts enable row level security;

drop policy if exists "Read own or admin contact" on public.profile_contacts;
create policy "Read own or admin contact" on public.profile_contacts for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- No insert, update or delete policies: changes go through set_my_phone() only.

create or replace function public.set_my_phone(p_phone text) returns text
language plpgsql security definer set search_path = public as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  phone text;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if length(digits) = 12 and left(digits, 2) = '91' then digits := right(digits, 10); end if;
  if length(digits) = 11 and left(digits, 1) = '0' then digits := right(digits, 10); end if;
  if digits !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a 10-digit Indian mobile number.'; end if;
  phone := '+91' || digits;
  insert into public.profile_contacts (user_id, phone) values (auth.uid(), phone)
  on conflict (user_id) do update set phone = excluded.phone, updated_at = now();
  return phone;
end $$;
revoke execute on function public.set_my_phone(text) from public, anon;
grant execute on function public.set_my_phone(text) to authenticated;
