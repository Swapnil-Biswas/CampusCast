-- Stage 24: Lost and found. A verified student posts a photo of an item they lost or found, with a short note
-- on what it is, where and when. Posts are open until the poster marks them returned or a moderator removes them.
-- No notifications or emails are sent. Safe to re-run. Run after dashboard-15 (it redefines resolve_report).

-- ============================================================
-- Items
-- ============================================================
create table if not exists public.found_items (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('lost', 'found')),
  name text not null check (char_length(name) between 2 and 60),
  details text not null check (char_length(details) between 5 and 500),   -- where and when, in the poster's words
  photo_path text not null check (char_length(photo_path) between 5 and 200),
  status text not null default 'open' check (status in ('open', 'returned', 'removed')),
  created_at timestamptz not null default now()
);
create index if not exists found_items_board_idx on public.found_items (status, created_at desc);
create index if not exists found_items_author_idx on public.found_items (author_id, created_at desc);
alter table public.found_items enable row level security;

-- Verified students see open items (not from people they blocked). The poster sees their own items in any status.
-- Admins see everything, including removed items.
drop policy if exists "Read found items" on public.found_items;
create policy "Read found items" on public.found_items for select to authenticated using (
  public.is_admin() or author_id = auth.uid()
  or (public.is_verified() and status = 'open' and not public.is_blocked_pair(author_id, auth.uid())));

drop policy if exists "Post found items" on public.found_items;
create policy "Post found items" on public.found_items for insert to authenticated
  with check (author_id = auth.uid() and public.is_verified() and status = 'open');

drop policy if exists "Update own found items" on public.found_items;
create policy "Update own found items" on public.found_items for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid() and status in ('open', 'returned'));

drop policy if exists "Delete own found items" on public.found_items;
create policy "Delete own found items" on public.found_items for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- Rules the policies cannot express: the photo must be in the poster's own folder, a poster may post at most
-- 5 items in 24 hours and hold at most 10 open items, and a poster can change only the status (never the text, photo or author).
create or replace function public.found_items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.photo_path not like new.author_id::text || '/%' then
      raise exception 'The photo must be uploaded by you.' using errcode = '42501';
    end if;
    if (select count(*) from public.found_items where author_id = new.author_id and created_at > now() - interval '24 hours') >= 5 then
      raise exception 'You have posted 5 items today. Please try again tomorrow.' using errcode = '53400';
    end if;
    if (select count(*) from public.found_items where author_id = new.author_id and status = 'open') >= 10 then
      raise exception 'You have 10 open posts. Mark some as returned first.' using errcode = '53400';
    end if;
    return new;
  end if;
  if (new.id, new.author_id, new.kind, new.name, new.details, new.photo_path, new.created_at)
     is distinct from (old.id, old.author_id, old.kind, old.name, old.details, old.photo_path, old.created_at) then
    if not public.is_admin() then raise exception 'Only the status of a post can be changed.' using errcode = '42501'; end if;
  end if;
  return new;
end $$;

drop trigger if exists found_items_guard on public.found_items;
create trigger found_items_guard before insert or update on public.found_items
  for each row execute function public.found_items_guard();

-- ============================================================
-- Photos: a private bucket. A photo can be read only by people who may see its post.
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('found-photos', 'found-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Read found photos" on storage.objects;
create policy "Read found photos" on storage.objects for select to authenticated using (
  bucket_id = 'found-photos' and public.is_verified()
  and (public.is_admin() or exists (select 1 from public.found_items f where f.photo_path = storage.objects.name)));  -- found_items' own row rules apply here

drop policy if exists "Upload found photos" on storage.objects;
create policy "Upload found photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'found-photos' and public.is_verified() and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Remove own found photos" on storage.objects;
create policy "Remove own found photos" on storage.objects for delete to authenticated
  using (bucket_id = 'found-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ============================================================
-- Reports and moderation: "found_item" joins the existing report flow (dashboard-4 and dashboard-15).
-- ============================================================
alter table public.reports drop constraint if exists reports_kind_check;
alter table public.reports add constraint reports_kind_check
  check (kind in ('connect_post', 'note', 'listing', 'message', 'user', 'found_item'));

create or replace function public.resolve_report(p_id uuid, p_remove boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reports;
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into r from public.reports where id = p_id and status = 'open';
  if r.id is null then raise exception 'That report is already resolved.'; end if;
  if p_remove then
    if r.kind = 'connect_post' then update public.connect_posts set status = 'removed' where id = r.ref_id;
    elsif r.kind = 'listing' then update public.listings set status = 'removed' where id = r.ref_id;
    elsif r.kind = 'note' then update public.notes set status = 'rejected', review_note = 'Removed after a report' where id = r.ref_id;
    elsif r.kind = 'message' then delete from public.messages where id = r.ref_id;
    elsif r.kind = 'found_item' then update public.found_items set status = 'removed' where id = r.ref_id;
    elsif r.kind = 'user' then
      if not exists (select 1 from public.mentor_profiles where user_id = r.ref_id) then
        raise exception 'This person is not a mentor. Mark the report reviewed instead.';
      end if;
      perform public.suspend_mentor(r.ref_id, true, coalesce(nullif(trim(coalesce(p_note, '')), ''), r.reason));
    end if;
  end if;
  update public.reports set status = case when p_remove then 'actioned' else 'dismissed' end, resolution = nullif(trim(coalesce(p_note, '')), ''),
    resolved_by = auth.uid(), resolved_at = now() where id = p_id;
  perform public.log_audit(case when p_remove then 'report.actioned' else 'report.dismissed' end, r.kind, r.ref_id::text, jsonb_build_object('reason', r.reason, 'note', p_note));
end $$;
grant execute on function public.resolve_report(uuid, boolean, text) to authenticated;

create or replace function public.report_queue() returns table (id uuid, kind text, ref_id uuid, reason text, created_at timestamptz, reporter_name text, preview text, owner_name text)
language sql stable security definer set search_path = public as $$
  select r.id, r.kind, r.ref_id, r.reason, r.created_at, rp.full_name,
         case r.kind
           when 'connect_post' then (select title || ' - ' || left(body, 120) from public.connect_posts where id = r.ref_id)
           when 'listing' then (select title || ' - Rs ' || price from public.listings where id = r.ref_id)
           when 'note' then (select title || ' (' || subject || ')' from public.notes where id = r.ref_id)
           when 'message' then (select left(body, 200) from public.messages where id = r.ref_id)
           when 'found_item' then (select name || ' - ' || left(details, 120) from public.found_items where id = r.ref_id)
           else null end,
         (select op.full_name from public.profiles op where op.id = case r.kind
            when 'connect_post' then (select author_id from public.connect_posts where id = r.ref_id)
            when 'listing' then (select seller_id from public.listings where id = r.ref_id)
            when 'note' then (select uploader_id from public.notes where id = r.ref_id)
            when 'message' then (select sender_id from public.messages where id = r.ref_id)
            when 'found_item' then (select author_id from public.found_items where id = r.ref_id)
            else r.ref_id end)
  from public.reports r join public.profiles rp on rp.id = r.reporter
  where public.is_admin() and r.status = 'open' order by r.created_at
$$;
grant execute on function public.report_queue() to authenticated;
