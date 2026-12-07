-- Profile photos are shown to other students. Safe to re-run. Run after dashboard-28-student-details.sql.
--
--   * A verified student can see the photo of any other verified person, unless either has blocked the other.
--   * Signed-out visitors cannot. Only the owner can change or remove a photo.
--   * The other details in student_details stay private.

create or replace function public.can_see_photo(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_verified() and exists (
    select 1 from public.profiles p
    where p.id = case when p_name ~ '^[0-9a-f-]{36}/avatar\.jpg$' then split_part(p_name, '/', 1)::uuid end
      and p.status = 'verified' and not public.is_blocked_pair(p.id, auth.uid()))
$$;
revoke execute on function public.can_see_photo(text) from public, anon;
grant execute on function public.can_see_photo(text) to authenticated;

drop policy if exists "See students' photos" on storage.objects;
create policy "See students' photos" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.can_see_photo(name));

-- Which of these people have a photo I may see. Gives away nothing else from their details.
create or replace function public.visible_photos(p_ids uuid[]) returns table (user_id uuid, photo_path text)
language sql stable security definer set search_path = public as $$
  select d.user_id, d.photo_path from public.student_details d
  where d.user_id = any(p_ids[1:200]) and d.photo_path is not null and public.can_see_photo(d.photo_path)
$$;
revoke execute on function public.visible_photos(uuid[]) from public, anon;
grant execute on function public.visible_photos(uuid[]) to authenticated;

notify pgrst, 'reload schema';
