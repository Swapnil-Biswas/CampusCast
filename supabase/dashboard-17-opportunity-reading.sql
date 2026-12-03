-- Research and internships: read a poster, PDF or link with AI, keep the poster privately. Safe to re-run.
-- Run after dashboard-16-research-internships.sql.
--
--   * A poster, PDF or photo is stored in the PRIVATE bucket `opportunity-files`, in a folder named after the person who
--     uploaded it. Only the uploader, admins, and verified students who can see a published post built from it can read it.
--   * A link is kept as the source link (https only). Nothing is fetched by the database.
--   * Publishing is looser for things like programme lists: a post needs a title, an organiser (or mentor), and a link
--     or how-to-apply. Deadlines and descriptions may be empty ("no fixed deadline"). Nothing is invented: a blank stays blank.

-- ============================================================
-- 1. More details and the source of each post
-- ============================================================
alter table public.research_posts add column if not exists organiser text;
alter table public.research_posts add column if not exists eligibility text;
alter table public.research_posts add column if not exists funding_note text;
alter table public.research_posts add column if not exists duration text;
alter table public.internships add column if not exists source_path text;
alter table public.research_posts add column if not exists source_path text;
alter table public.research_posts add column if not exists source_mime text;
alter table public.research_posts add column if not exists source_url text;
alter table public.research_posts add column if not exists read_by_ai boolean not null default false;
alter table public.internships add column if not exists source_mime text;
alter table public.internships add column if not exists source_url text;
alter table public.internships add column if not exists read_by_ai boolean not null default false;

-- ============================================================
-- 2. Rules (replaced each run, so the file can be re-run)
-- ============================================================
alter table public.research_posts drop constraint if exists research_published_complete_check;
alter table public.research_posts add constraint research_published_complete_check check (
  status = 'draft' or (title is not null and (organiser is not null or mentor_name is not null)
    and (link is not null or how_to_apply is not null) and published_at is not null));
alter table public.internships drop constraint if exists internships_published_complete_check;
alter table public.internships add constraint internships_published_complete_check check (
  status = 'draft' or (title is not null and organiser is not null and work_mode is not null
    and (work_mode = 'remote' or location is not null) and (link is not null or how_to_apply is not null) and published_at is not null));

do $$
declare c record;
begin
  for c in select * from (values
    ('research_posts', 'research_more_text_check', $c$check (char_length(organiser) <= 160 and char_length(eligibility) <= 1000 and char_length(funding_note) <= 200 and char_length(duration) <= 80)$c$),
    ('research_posts', 'research_source_check', $c$check ((source_url is null or (source_url ~* '^https://[^[:space:]]+$' and char_length(source_url) <= 500)) and (source_mime is null or source_mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain')) and (source_path is null or char_length(source_path) <= 200))$c$),
    ('internships', 'internships_source_check', $c$check ((source_url is null or (source_url ~* '^https://[^[:space:]]+$' and char_length(source_url) <= 500)) and (source_mime is null or source_mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain')) and (source_path is null or char_length(source_path) <= 200))$c$)
  ) as t(tbl, name, body)
  loop
    if exists (select 1 from pg_constraint where conname = c.name and conrelid = format('public.%I', c.tbl)::regclass) then
      execute format('alter table public.%I drop constraint %I', c.tbl, c.name);
    end if;
    execute format('alter table public.%I add constraint %I %s', c.tbl, c.name, c.body);
  end loop;
end $$;

-- ============================================================
-- 3. Private poster storage
-- ============================================================
insert into storage.buckets (id, name, public) values ('opportunity-files', 'opportunity-files', false)
  on conflict (id) do nothing;

drop policy if exists "Upload opportunity files" on storage.objects;
create policy "Upload opportunity files" on storage.objects for insert to authenticated with check (
  bucket_id = 'opportunity-files' and (storage.foldername(name))[1] = auth.uid()::text
  and (public.can_post_research() or public.can_post_internships()));

drop policy if exists "Read opportunity files" on storage.objects;
create policy "Read opportunity files" on storage.objects for select to authenticated using (
  bucket_id = 'opportunity-files' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
    or (public.is_verified() and (
      exists (select 1 from public.research_posts r where r.source_path = name and r.status = 'published')
      or exists (select 1 from public.internships i where i.source_path = name and i.status = 'published')))));
