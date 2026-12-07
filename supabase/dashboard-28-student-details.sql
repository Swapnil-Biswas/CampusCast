-- The profile page: private student details and a profile photo. Safe to re-run. Run after setup.sql.
--
--   * Only the student can read or change their own details and photo. Nobody else can, admins included.
--     (dashboard-29 later lets other students see the photo, not the details.)
--   * Everything is optional. Government ID numbers are not collected.

create table if not exists public.student_details (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  gender text check (char_length(gender) <= 30),
  date_of_birth date,
  blood_group text check (char_length(blood_group) <= 3),
  phone text check (char_length(phone) <= 20),
  personal_email text check (char_length(personal_email) <= 120),
  residence text check (char_length(residence) <= 30),
  address text check (char_length(address) <= 300),
  city text check (char_length(city) <= 60),
  state text check (char_length(state) <= 60),
  pincode text check (char_length(pincode) <= 10),
  parent_name text check (char_length(parent_name) <= 80),
  parent_phone text check (char_length(parent_phone) <= 20),
  admission_year smallint check (admission_year between 2000 and 2100),
  photo_path text check (photo_path = user_id::text || '/avatar.jpg'),
  updated_at timestamptz not null default now()
);
alter table public.student_details enable row level security;
revoke all on public.student_details from anon;
grant select, insert, update on public.student_details to authenticated;

drop policy if exists "Own details" on public.student_details;
create policy "Own details" on public.student_details for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 524288, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Own avatar" on storage.objects;
create policy "Own avatar" on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '/avatar.jpg')
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '/avatar.jpg');

notify pgrst, 'reload schema';
