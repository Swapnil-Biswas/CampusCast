-- Stage 14: department circulars (a PDF or photo, read by AI into a draft, checked and published by a teacher).
-- Safe to re-run. Run after setup.sql, dashboard-1-engine.sql, dashboard-2-admin.sql and dashboard-6-exams.sql
-- (which created `departments`). If dashboard-1 is ever run again, run this file again too (dashboard-1 puts back the
-- older urgency rule, and then teachers could not publish "Today" circulars).
--
-- Who posts: someone a super-admin has ticked for a department (profiles.circular_depts), for those departments only,
-- or a super-admin, for any department or the whole college. Teachers do NOT become admins. Nobody else approves.
-- The AI only fills in a DRAFT; a person always presses Publish.
--
-- Who sees a published circular: verified students of its departments (and years, if any are chosen), the people who
-- post for one of those departments, and admins. The uploaded file is readable by exactly the same people.
--
-- Publishing also creates an ordinary announcement (category 'department'), so the home feed, search, read receipts,
-- Save, "Remind me" and alerts work for circulars too. Editing, withdrawing or deleting the circular updates it.

-- ============================================================
-- 1. Who may post for which department
-- ============================================================
-- Profiles have no update policy, so this column can only be changed by set_circular_depts() (or the console).
alter table public.profiles add column if not exists circular_depts text[] not null default '{}';

create or replace function public.set_circular_depts(p_user uuid, p_depts text[]) returns void
language plpgsql security definer set search_path = public as $$
declare bad text[];
begin
  if not public.is_super_admin() then raise exception 'Only a super-admin can choose who posts circulars.' using errcode = '42501'; end if;
  p_depts := coalesce(p_depts, '{}');
  select array_agg(d) into bad from unnest(p_depts) d where not exists (select 1 from public.departments x where x.name = d and x.active);
  if bad is not null then raise exception 'Unknown department: %', bad[1]; end if;
  update public.profiles set circular_depts = p_depts where id = p_user and (status = 'verified' or cardinality(p_depts) = 0);
  if not found then raise exception 'That person is not ID-verified yet.'; end if;
  perform public.log_audit('circular.posting_depts', 'profile', p_user::text, jsonb_build_object('departments', p_depts));
end $$;
revoke execute on function public.set_circular_depts(uuid, text[]) from public, anon;
grant execute on function public.set_circular_depts(uuid, text[]) to authenticated;

-- May the signed-in user post circulars at all?
create or replace function public.can_post_circulars() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or coalesce(
    (select status = 'verified' and cardinality(circular_depts) > 0 from public.profiles where id = auth.uid()), false)
$$;
grant execute on function public.can_post_circulars() to authenticated;

-- May the signed-in user post for exactly these departments? null = every department (super-admins only).
create or replace function public.can_post_circular_depts(p_depts text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or coalesce(
    (select status = 'verified' and cardinality(p_depts) > 0 and p_depts <@ circular_depts
     from public.profiles where id = auth.uid()), false)
$$;
grant execute on function public.can_post_circular_depts(text[]) to authenticated;

-- Does the signed-in user post for at least one of these departments? (Colleagues may read, not edit.)
create or replace function public.posts_for_any_dept(p_depts text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select status = 'verified' and cardinality(circular_depts) > 0 and (p_depts is null or p_depts && circular_depts)
     from public.profiles where id = auth.uid()), false)
$$;
grant execute on function public.posts_for_any_dept(text[]) to authenticated;

-- "Reaches N students" on the review screen.
create or replace function public.circular_audience_size(p_depts text[], p_years smallint[]) returns integer
language plpgsql stable security definer set search_path = public as $$
declare n integer;
begin
  if not public.can_post_circular_depts(p_depts) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select count(*) into n from public.profiles p
  where p.status = 'verified'
    and (p_depts is null or p.branch = any (p_depts))
    and (p_years is null or cardinality(p_years) = 0 or p.year = any (p_years));
  return n;
end $$;
revoke execute on function public.circular_audience_size(text[], smallint[]) from public, anon;
grant execute on function public.circular_audience_size(text[], smallint[]) to authenticated;

-- ============================================================
-- 2. Circulars
-- ============================================================
create table if not exists public.circulars (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'general' check (kind in ('general', 'academic', 'exam', 'fees', 'event', 'placement', 'holiday')),
  title text not null default 'Untitled circular' check (char_length(title) between 3 and 140),
  summary text check (char_length(summary) <= 3500),
  ref_number text check (char_length(ref_number) <= 120),
  issued_on date,
  issued_by text check (char_length(issued_by) <= 160),
  audience_depts text[],                 -- null = every department (super-admins only)
  audience_years smallint[] check (audience_years is null or audience_years <@ array[1, 2, 3, 4, 5]::smallint[]),  -- null = every year
  sections text check (char_length(sections) <= 80),   -- a label only: sections are typed by students and not checked
  urgency smallint not null default 2 check (urgency between 0 and 3),
  deadline_at timestamptz,               -- last date to pay, apply, submit ...
  event_at timestamptz,                  -- when the thing it announces happens
  link text check (link is null or link ~* '^https?://'),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 60000),
  status text not null default 'draft' check (status in ('draft', 'published', 'withdrawn')),
  announcement_id uuid references public.announcements (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint circulars_published_needs_text check (status <> 'published' or char_length(trim(coalesce(summary, ''))) >= 1)
);
create index if not exists circulars_status_idx on public.circulars (status, published_at desc);
create index if not exists circulars_audience_idx on public.circulars using gin (audience_depts);
create index if not exists circulars_announcement_idx on public.circulars (announcement_id);
alter table public.circulars enable row level security;

-- May the signed-in user edit this circular? (All of its departments must be theirs.)
create or replace function public.circular_manageable(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.circulars c where c.id = p_id and public.can_post_circular_depts(c.audience_depts))
$$;
grant execute on function public.circular_manageable(uuid) to authenticated;

drop policy if exists "Read circulars" on public.circulars;
create policy "Read circulars" on public.circulars for select to authenticated using (
  public.can_post_circular_depts(audience_depts)
  or (status <> 'draft' and public.is_admin())
  or (status = 'published' and (public.audience_match(audience_depts, audience_years, null) or public.posts_for_any_dept(audience_depts)))
);
drop policy if exists "Create circulars" on public.circulars;
create policy "Create circulars" on public.circulars for insert to authenticated
  with check (public.can_post_circular_depts(audience_depts));
drop policy if exists "Edit circulars" on public.circulars;
create policy "Edit circulars" on public.circulars for update to authenticated
  using (public.can_post_circular_depts(audience_depts))
  with check (public.can_post_circular_depts(audience_depts));
-- A published circular is withdrawn first, so nothing students are reading disappears by one slip.
drop policy if exists "Delete circulars" on public.circulars;
create policy "Delete circulars" on public.circulars for delete to authenticated
  using (public.can_post_circular_depts(audience_depts) and (status <> 'published' or public.is_super_admin()));

-- ============================================================
-- 3. The announcement behind a published circular
-- ============================================================
-- The rule from dashboard-1 (only admins mark Now or Today), plus one exception: the announcement this file writes for
-- a circular, whose urgency circulars_publish() has already checked.
create or replace function public.announcements_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.urgency <= 1 and not public.is_admin()
     and coalesce(current_setting('campuscast.circular', true), '') <> 'on' then
    raise exception 'Only admins can mark a notice Now or Today.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then new.author_id := coalesce(new.author_id, auth.uid()); end if;
  new.updated_at := now();
  if new.status = 'live' and new.publish_at > now() then new.status := 'scheduled'; end if;
  if new.status = 'scheduled' and new.publish_at <= now() then new.status := 'live'; end if;
  return new;
end $$;

create or replace function public.circulars_publish() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  body_text text;
  show_at timestamptz;
  old_show timestamptz;
  fresh boolean;
  moved boolean;
  ann uuid;
begin
  new.updated_at := now();
  new.title := trim(new.title);
  if cardinality(new.audience_depts) = 0 then new.audience_depts := null; end if;
  if cardinality(new.audience_years) = 0 then new.audience_years := null; end if;
  if exists (select 1 from unnest(new.audience_depts) d where not exists (select 1 from public.departments x where x.name = d)) then
    raise exception 'Unknown department.';
  end if;
  if auth.uid() is not null and new.urgency = 0 and not public.is_admin() and (tg_op = 'INSERT' or old.urgency <> 0) then
    raise exception 'Only admins can mark a circular Now.' using errcode = '42501';
  end if;
  -- These are kept by the database; whatever was sent for them is ignored.
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.announcement_id := null; new.published_at := null; new.published_by := null;
  else
    new.created_by := old.created_by; new.announcement_id := old.announcement_id;
    new.published_at := old.published_at; new.published_by := old.published_by;
    -- The announcement was deleted (this is the foreign key clearing the link): keep it cleared.
    if old.announcement_id is not null and not exists (select 1 from public.announcements where id = old.announcement_id) then
      new.announcement_id := null;
    end if;
  end if;

  if new.status = 'published' then
    fresh := tg_op = 'INSERT' or old.status <> 'published';
    if fresh then new.published_at := now(); new.published_by := auth.uid(); end if;
    body_text := left(trim(new.summary)
      || case when new.deadline_at is not null then E'\n\nLast date: ' || to_char(new.deadline_at at time zone 'Asia/Kolkata', 'DD Mon YYYY, HH12:MI AM') else '' end
      || case when new.sections is not null then E'\nSections: ' || new.sections else '' end
      || case when new.ref_number is not null then E'\nRef: ' || new.ref_number else '' end
      || case when new.issued_by is not null then E'\nIssued by: ' || new.issued_by else '' end, 4000);
    show_at := coalesce(new.deadline_at, new.event_at);

    perform set_config('campuscast.circular', 'on', true);
    if new.announcement_id is null then
      insert into public.announcements (author_id, title, body, category, urgency, audience_depts, audience_years, event_at, status)
      values (auth.uid(), new.title, body_text, 'department', new.urgency, new.audience_depts, new.audience_years, show_at, 'live')
      returning id into ann;       -- going live notifies the audience (announcements_fanout)
      new.announcement_id := ann;
    else
      if not fresh then old_show := coalesce(old.deadline_at, old.event_at); end if;
      update public.announcements set
        title = new.title, body = body_text, urgency = new.urgency, audience_depts = new.audience_depts,
        audience_years = new.audience_years, event_at = show_at, status = 'live',
        publish_at = case when fresh then now() else publish_at end   -- publishing again notifies again
      where id = new.announcement_id;
      if not fresh then
        moved := show_at is distinct from old_show;
        -- A changed date: tell the audience again. A wider audience: tell the people who were just added.
        insert into public.notifications (user_id, kind, title, body, url, urgency, ref_id)
        select p.id, 'announcement', case when t.was_in then 'Updated: ' || new.title else new.title end,
               left(body_text, 160), '/dashboard?open=' || new.announcement_id, new.urgency, new.announcement_id
        from public.profiles p
        cross join lateral (select (old.audience_depts is null or p.branch = any (old.audience_depts))
                               and (old.audience_years is null or p.year = any (old.audience_years)) as was_in) t
        where p.status = 'verified' and p.id is distinct from auth.uid()
          and (new.audience_depts is null or p.branch = any (new.audience_depts))
          and (new.audience_years is null or p.year = any (new.audience_years))
          and (moved or not coalesce(t.was_in, false));
        -- Reminders set before the date moved move with it (those that would now be in the past are dropped).
        if moved and show_at is not null and old_show is not null then
          with gone as (
            delete from public.reminders where kind = 'announcement' and ref_id = new.announcement_id and sent_at is null returning *
          )
          insert into public.reminders (user_id, kind, ref_id, title, url, remind_at)
          select user_id, kind, ref_id, new.title, url, remind_at + (show_at - old_show) from gone
          where remind_at + (show_at - old_show) > now()
          on conflict do nothing;
        end if;
      end if;
    end if;
    perform set_config('campuscast.circular', 'off', true);

  elsif tg_op = 'UPDATE' and old.status = 'published' and new.announcement_id is not null
        and new.announcement_id::text is distinct from current_setting('campuscast.circular_gone', true) then
    -- Withdrawn (or back to a draft): it leaves the feed and nobody is reminded about it.
    perform set_config('campuscast.circular', 'on', true);
    update public.announcements set status = 'archived' where id = new.announcement_id and status <> 'archived';
    perform set_config('campuscast.circular', 'off', true);
    delete from public.reminders where kind = 'announcement' and ref_id = new.announcement_id and sent_at is null;
  end if;
  return new;
end $$;
drop trigger if exists circulars_publish on public.circulars;
create trigger circulars_publish before insert or update on public.circulars
  for each row execute function public.circulars_publish();

create or replace function public.circulars_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.announcement_id is not null then
    delete from public.reminders where kind = 'announcement' and ref_id = old.announcement_id and sent_at is null;
    delete from public.announcements where id = old.announcement_id;
  end if;
  return old;
end $$;
drop trigger if exists circulars_deleted on public.circulars;
create trigger circulars_deleted after delete on public.circulars for each row execute function public.circulars_deleted();

-- An admin who archives or deletes the announcement (Notices & reach) withdraws the circular too.
create or replace function public.circular_announcement_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    -- The row is on its way out, so circulars_publish() must not try to archive it as well.
    perform set_config('campuscast.circular_gone', old.id::text, true);
    update public.circulars set status = 'withdrawn' where announcement_id = old.id and status = 'published';
    perform set_config('campuscast.circular_gone', '', true);
    return old;
  end if;
  if new.status = 'archived' and old.status <> 'archived' and coalesce(current_setting('campuscast.circular', true), '') <> 'on' then
    update public.circulars set status = 'withdrawn' where announcement_id = new.id and status = 'published';
  end if;
  return new;
end $$;
drop trigger if exists circular_announcement_archived on public.announcements;
create trigger circular_announcement_archived after update on public.announcements
  for each row execute function public.circular_announcement_removed();
drop trigger if exists circular_announcement_deleted on public.announcements;
create trigger circular_announcement_deleted before delete on public.announcements
  for each row execute function public.circular_announcement_removed();

create or replace function public.circulars_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and ((tg_op = 'INSERT' and new.status <> 'draft') or (tg_op = 'UPDATE' and old.status <> new.status)) then
    perform public.log_audit('circular.' || new.status, 'circular', new.id::text, jsonb_build_object('title', new.title));
  end if;
  return new;
end $$;
drop trigger if exists circulars_audit on public.circulars;
create trigger circulars_audit after insert or update on public.circulars for each row execute function public.circulars_audit();

-- ============================================================
-- 4. The uploaded files (PDF or a photo) and what the AI read from them
-- ============================================================
create table if not exists public.circular_documents (
  id uuid primary key default gen_random_uuid(),
  circular_id uuid not null references public.circulars (id) on delete cascade,
  storage_path text not null unique,            -- in the circular-files bucket: <uploader id>/<file id>.<ext>
  original_filename text not null,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  page_count smallint check (page_count is null or page_count > 0),
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists circular_documents_circular_idx on public.circular_documents (circular_id);
create index if not exists circular_documents_sha_idx on public.circular_documents (sha256);
alter table public.circular_documents enable row level security;

-- Anyone who can read the circular can read its documents' rows (so students get the file of a published one).
drop policy if exists "Read circular documents" on public.circular_documents;
create policy "Read circular documents" on public.circular_documents for select to authenticated
  using (exists (select 1 from public.circulars c where c.id = circular_documents.circular_id));
drop policy if exists "Add circular documents" on public.circular_documents;
create policy "Add circular documents" on public.circular_documents for insert to authenticated
  with check (uploaded_by = auth.uid() and public.circular_manageable(circular_id)
    and storage_path like auth.uid()::text || '/%');   -- never point a circular at somebody else's file
drop policy if exists "Remove circular documents" on public.circular_documents;
create policy "Remove circular documents" on public.circular_documents for delete to authenticated
  using (public.circular_manageable(circular_id));

create table if not exists public.circular_extractions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.circular_documents (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  attempt smallint not null default 1,
  error text,
  model text,
  ocr_used boolean not null default false,
  result jsonb,
  field_meta jsonb not null default '{}',
  requires_review boolean not null default true,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists circular_extractions_doc_idx on public.circular_extractions (document_id, created_at desc);
alter table public.circular_extractions enable row level security;

create or replace function public.circular_touch() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists circular_extractions_touch on public.circular_extractions;
create trigger circular_extractions_touch before update on public.circular_extractions for each row execute function public.circular_touch();

create or replace function public.circular_document_manageable(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.circular_documents d where d.id = p_doc and public.circular_manageable(d.circular_id))
$$;
grant execute on function public.circular_document_manageable(uuid) to authenticated;

-- Students never see extraction data.
drop policy if exists "Posters read circular extractions" on public.circular_extractions;
create policy "Posters read circular extractions" on public.circular_extractions for select to authenticated using (public.circular_document_manageable(document_id));
drop policy if exists "Posters start circular extractions" on public.circular_extractions;
create policy "Posters start circular extractions" on public.circular_extractions for insert to authenticated with check (public.circular_document_manageable(document_id));
drop policy if exists "Posters update circular extractions" on public.circular_extractions;
create policy "Posters update circular extractions" on public.circular_extractions for update to authenticated
  using (public.circular_document_manageable(document_id)) with check (public.circular_document_manageable(document_id));

create or replace function public.circular_find_duplicates(p_sha256 text)
returns table (circular_id uuid, title text, status text)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.status from public.circular_documents d join public.circulars c on c.id = d.circular_id
  where d.sha256 = lower(p_sha256) and public.circular_manageable(c.id)
$$;
revoke execute on function public.circular_find_duplicates(text) from public, anon;
grant execute on function public.circular_find_duplicates(text) to authenticated;

-- ============================================================
-- 5. Private storage for the files
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('circular-files', 'circular-files', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Posters upload circular files" on storage.objects;
create policy "Posters upload circular files" on storage.objects for insert to authenticated
  with check (bucket_id = 'circular-files' and public.can_post_circulars() and (storage.foldername(name))[1] = auth.uid()::text);

-- Read: the uploader while they can still post, or anyone who can read the circular the file belongs to.
drop policy if exists "Read circular files" on storage.objects;
create policy "Read circular files" on storage.objects for select to authenticated
  using (bucket_id = 'circular-files' and (
    ((storage.foldername(name))[1] = auth.uid()::text and public.can_post_circulars())
    or exists (select 1 from public.circular_documents d where d.storage_path = storage.objects.name)
  ));

drop policy if exists "Remove circular files" on storage.objects;
create policy "Remove circular files" on storage.objects for delete to authenticated
  using (bucket_id = 'circular-files' and (
    public.is_super_admin()
    or ((storage.foldername(name))[1] = auth.uid()::text and public.can_post_circulars())
  ));
