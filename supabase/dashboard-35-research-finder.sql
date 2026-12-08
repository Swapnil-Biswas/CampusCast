-- Stage 35: the research opportunities finder. Safe to re-run.
-- Run after dashboard-16-research-internships.sql, dashboard-17-opportunity-reading.sql, dashboard-5-alerts.sql (the job
-- secret) and dashboard-34-internship-finder.sql (its company list is read for research roles too).
--
-- 1. Once a day a job reads the official programme pages on the admins' list (IIT, IISc and science academy summer research
--    programmes, company research labs) and the companies' own job boards (Greenhouse, Lever, Ashby) for research intern
--    roles in India or remote worldwide. Each one gets a trust score (0 to 100) with its reasons.
-- 2. Only finds scoring 60 or above are kept, as DRAFTS. Students see nothing until an admin publishes it, and nothing
--    found scoring under 60 can be published.
-- 3. A found draft nobody published is deleted (and not added again): 5 days after it was found when it has no apply-by
--    date, or once its apply-by date has passed.

-- ============================================================
-- 1. Where a found research post came from, and its trust score
-- ============================================================
alter table public.research_posts add column if not exists source text;          -- page | greenhouse | lever | ashby; null = posted by a person
alter table public.research_posts add column if not exists source_id text;       -- page:<id>:<year> or <board>:<job id>, so the same one is never added twice
alter table public.research_posts add column if not exists found_at timestamptz;
alter table public.research_posts add column if not exists last_seen_at timestamptz;   -- the last daily search that still found it
alter table public.research_posts add column if not exists posted_at timestamptz;
alter table public.research_posts add column if not exists trust_score integer;
alter table public.research_posts add column if not exists trust jsonb;          -- { checks: [{ key, ok, points, max, label }], flags: [{ key, points, label }] }

-- A found post has no author (no person wrote it). Every other post still must have one.
alter table public.research_posts alter column author_id drop not null;

do $$
begin
  alter table public.research_posts drop constraint if exists research_finder_check;
  alter table public.research_posts add constraint research_finder_check check (
    (source is null and source_id is null and author_id is not null)
    or (source in ('page', 'greenhouse', 'lever', 'ashby') and source_id is not null and char_length(source_id) <= 120));
  alter table public.research_posts drop constraint if exists research_trust_check;
  alter table public.research_posts add constraint research_trust_check check (trust_score is null or trust_score between 0 and 100);
  if not exists (select 1 from pg_constraint where conname = 'research_source_unique' and conrelid = 'public.research_posts'::regclass) then
    alter table public.research_posts add constraint research_source_unique unique (source, source_id);
  end if;
end $$;

-- Nothing found that scores under 60 is ever published (the finder does not even keep it).
create or replace function public._research_trusted_only() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'published' and new.source is not null and coalesce(new.trust_score, 0) < 60 then
    raise exception 'Only found research scoring 60 or above can be published.' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists research_trusted_only on public.research_posts;
create trigger research_trusted_only before insert or update on public.research_posts
  for each row execute function public._research_trusted_only();

-- Finds an admin discarded, or that expired unpublished: the finder never adds them again.
create table if not exists public.research_finder_skip (
  source text not null,
  source_id text not null,
  skipped_at timestamptz not null default now(),
  primary key (source, source_id)
);
alter table public.research_finder_skip enable row level security;   -- no policies: only the functions below touch it

-- ============================================================
-- 2. The official programme pages read once a day (admins keep this list)
-- ============================================================
create table if not exists public.research_finder_pages (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 3 and 120),          -- the programme, e.g. SURGE
  organiser text not null check (char_length(organiser) between 2 and 160), -- e.g. IIT Kanpur
  url text not null unique check (url ~* '^https://[^[:space:]]+$' and char_length(url) <= 500),
  keyword text check (keyword is null or char_length(keyword) between 3 and 80),   -- on a page about many things, read only around this
  kind text not null default 'institute' check (kind in ('institute', 'academy', 'company')),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
-- A programme often spreads its details over two pages (SURGE: who can apply on its home page, dates on another).
alter table public.research_finder_pages add column if not exists also_url text;
do $$
begin
  alter table public.research_finder_pages drop constraint if exists research_finder_pages_also_check;
  alter table public.research_finder_pages add constraint research_finder_pages_also_check check (also_url is null or (also_url ~* '^https://[^[:space:]]+$' and char_length(also_url) <= 500));
end $$;
alter table public.research_finder_pages enable row level security;
revoke all on public.research_finder_pages from anon;
grant select, insert, delete on public.research_finder_pages to authenticated;
drop policy if exists "Admins read research pages" on public.research_finder_pages;
create policy "Admins read research pages" on public.research_finder_pages for select to authenticated using (public.is_admin());
drop policy if exists "Admins add research pages" on public.research_finder_pages;
create policy "Admins add research pages" on public.research_finder_pages for insert to authenticated with check (public.is_admin());
drop policy if exists "Admins remove research pages" on public.research_finder_pages;
create policy "Admins remove research pages" on public.research_finder_pages for delete to authenticated using (public.is_admin());

-- Pages an admin removed: running this file again never puts them back. Adding one again clears it from here.
create table if not exists public.research_finder_pages_removed (
  url text primary key,
  removed_at timestamptz not null default now()
);
alter table public.research_finder_pages_removed enable row level security;   -- no policies: only the trigger touches it
create or replace function public._research_page_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.research_finder_pages_removed (url) values (old.url) on conflict do nothing;
    return old;
  end if;
  delete from public.research_finder_pages_removed where url = new.url;
  return new;
end $$;
revoke execute on function public._research_page_removed() from public, anon, authenticated;
drop trigger if exists research_page_removed on public.research_finder_pages;
create trigger research_page_removed after insert or delete on public.research_finder_pages
  for each row execute function public._research_page_removed();

-- The starting list (checked on 2026-12-08: each site's robots.txt allows reading these pages).
-- Not on it: IIT Gandhinagar SRIP (its site shows a bot check to automated readers), IIIT Hyderabad (its pages need
-- JavaScript), IIT Bombay's research internship awards and IIT Hyderabad's SURE (no fixed official page). Admins can add pages.
insert into public.research_finder_pages (name, organiser, url, also_url, keyword, kind)
select v.name, v.organiser, v.url, v.also_url, v.keyword, v.kind from (values
  ('SURGE summer research programme', 'IIT Kanpur', 'https://surge.iitk.ac.in/', 'https://surge.iitk.ac.in/node/4', null, 'institute'),
  ('Summer Fellowship Programme', 'IIT Madras', 'https://sfp.iitm.ac.in/', null, null, 'institute'),
  ('SPARK summer internship', 'IIT Roorkee', 'https://spark.iitr.ac.in/', null, null, 'institute'),
  ('Chemical Engineering summer internships', 'IISc Bengaluru', 'https://chemeng.iisc.ac.in/opportunities/internships/', null, null, 'institute'),
  ('Mechanical Engineering summer internship', 'IISc Bengaluru', 'https://mecheng.iisc.ac.in/summer-internship/', null, null, 'institute'),
  ('Science Academies'' Summer Research Fellowship (IAS-INSA-NASI)', 'Indian National Science Academy', 'https://insaindia.res.in/', null, 'Summer Research Fellowship', 'academy'),
  ('Adobe Research internships', 'Adobe Research', 'https://research.adobe.com/careers/', null, 'intern', 'company'),
  ('Research Fellows Program', 'Microsoft Research India', 'https://www.microsoft.com/en-us/research/academic-program/research-fellows-program-at-microsoft-research-india/', null, null, 'company')
) as v(name, organiser, url, also_url, keyword, kind)
where not exists (select 1 from public.research_finder_pages_removed r where r.url = v.url)
on conflict (url) do nothing;

-- ============================================================
-- 3. A record of every search
-- ============================================================
create table if not exists public.research_finder_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  trigger text not null check (trigger in ('daily', 'admin')),
  ran_by uuid references auth.users (id) on delete set null,
  found integer not null default 0,     -- scoring 60 or above
  added integer not null default 0,
  report jsonb not null default '{}',   -- per source: a number or "error: ...", and what each programme page showed
  seconds numeric(6, 1)
);
create index if not exists research_finder_runs_at_idx on public.research_finder_runs (ran_at desc);
alter table public.research_finder_runs enable row level security;
drop policy if exists "Admins read research finder runs" on public.research_finder_runs;
create policy "Admins read research finder runs" on public.research_finder_runs for select to authenticated using (public.is_admin());

-- What the job reads: the programme pages, and the company job boards on the internship finder's list.
create or replace function public.research_finder_sources(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pages jsonb; boards jsonb := '[]';
begin
  if not (public._job_ok(coalesce(p_secret, '')) or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'organiser', organiser, 'url', url, 'also_url', also_url, 'keyword', keyword, 'kind', kind) order by id), '[]')
    into pages from (select * from public.research_finder_pages order by id limit 100) p;
  if to_regclass('public.internship_finder_companies') is not null then
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('ats', ats, 'slug', slug, 'name', name) order by name), '[]')
      from (select * from public.internship_finder_companies order by name limit 200) c$q$ into boards;
  end if;
  return jsonb_build_object('pages', pages, 'boards', boards);
end $$;
revoke execute on function public.research_finder_sources(text) from public;
grant execute on function public.research_finder_sources(text) to anon, authenticated;

create or replace function public.research_finder_log(p_secret text, p_found integer, p_added integer, p_report jsonb, p_seconds numeric) returns void
language plpgsql security definer set search_path = public as $$
declare job boolean := public._job_ok(coalesce(p_secret, ''));
begin
  if not (job or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  insert into public.research_finder_runs (trigger, ran_by, found, added, report, seconds)
  values (case when job then 'daily' else 'admin' end, case when job then null else auth.uid() end,
    greatest(coalesce(p_found, 0), 0), greatest(coalesce(p_added, 0), 0),
    case when jsonb_typeof(p_report) = 'object' then p_report else '{}' end, least(greatest(coalesce(p_seconds, 0), 0), 9999));
  delete from public.research_finder_runs where ran_at < now() - interval '90 days';
end $$;
revoke execute on function public.research_finder_log(text, integer, integer, jsonb, numeric) from public;
grant execute on function public.research_finder_log(text, integer, integer, jsonb, numeric) to anon, authenticated;

-- ============================================================
-- 4. Saving what the finder found (as drafts), and clearing what nobody published
-- ============================================================
-- Found drafts nobody published: deleted 5 days after they were found when they have no apply-by date, or once the date
-- has passed. They are remembered, so the finder does not add them again. Published posts are never touched.
create or replace function public._research_finder_expire() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  insert into public.research_finder_skip (source, source_id)
  select source, source_id from public.research_posts
  where status = 'draft' and source is not null
    and ((deadline is null and found_at < now() - interval '5 days') or deadline < today)
  on conflict do nothing;
  delete from public.research_posts
  where status = 'draft' and source is not null
    and ((deadline is null and found_at < now() - interval '5 days') or deadline < today);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public._research_finder_expire() from public, anon, authenticated;

-- Called by the daily job (with the job secret) or by an admin pressing "Find research now".
-- p_items: [{ source, source_id, source_url, title, organiser, field, description, mentor_name, eligibility, funding_note,
--             duration, deadline (YYYY-MM-DD), how_to_apply, link, posted_at, trust_score, trust }]
-- Skipped: a score under 60, anything discarded or expired before, the same title at the same organiser as a post already
-- here, and anything whose deadline has passed. One already saved is only marked as seen again (and a draft takes a
-- later deadline, when the official page extends it). Returns how many drafts were added.
create or replace function public.research_finder_save(p_secret text, p_items jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare it jsonb; n integer := 0; t text; org text; sid text; added integer; dl date; score integer;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not (public._job_ok(coalesce(p_secret, '')) or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  perform public._research_finder_expire();
  if jsonb_typeof(p_items) <> 'array' then return 0; end if;
  for it in select value from jsonb_array_elements(p_items) limit 300 loop
    t := left(btrim(coalesce(it->>'title', '')), 160);
    org := left(btrim(coalesce(it->>'organiser', '')), 160);
    sid := left(btrim(coalesce(it->>'source_id', '')), 120);
    score := case when jsonb_typeof(it->'trust_score') = 'number' then least(greatest(round((it->>'trust_score')::numeric)::int, 0), 100) end;
    continue when char_length(t) < 3 or char_length(org) < 2 or sid = ''
      or coalesce(it->>'source', '') not in ('page', 'greenhouse', 'lever', 'ashby') or coalesce(score, 0) < 60;
    dl := case when it->>'deadline' ~ '^\d{4}-\d{2}-\d{2}$' then (it->>'deadline')::date end;
    update public.research_posts set last_seen_at = now(),
      deadline = case when status = 'draft' and dl is not null and (deadline is null or dl > deadline) then dl else deadline end
    where source = it->>'source' and source_id = sid;
    continue when found;
    continue when (dl is not null and dl < today)
      or exists (select 1 from public.research_finder_skip s where s.source = it->>'source' and s.source_id = sid)
      or exists (select 1 from public.research_posts r where lower(btrim(r.title)) = lower(t) and lower(btrim(coalesce(r.organiser, ''))) = lower(org));
    insert into public.research_posts (
      author_id, status, title, organiser, field, description, mentor_name, eligibility, funding_note, duration, deadline,
      how_to_apply, link, source_url, source, source_id, found_at, last_seen_at, posted_at, trust_score, trust)
    values (
      null, 'draft', t, org,
      case when char_length(btrim(coalesce(it->>'field', ''))) between 2 and 80 then btrim(it->>'field') end,
      nullif(left(it->>'description', 4000), ''), nullif(left(it->>'mentor_name', 120), ''),
      nullif(left(it->>'eligibility', 1000), ''), nullif(left(it->>'funding_note', 200), ''), nullif(left(it->>'duration', 80), ''),
      dl, nullif(left(it->>'how_to_apply', 2000), ''),
      case when it->>'link' ~* '^https://[^[:space:]]+$' then left(it->>'link', 500) end,
      case when it->>'source_url' ~* '^https://[^[:space:]]+$' then left(it->>'source_url', 500) end,
      it->>'source', sid, now(), now(),
      case when it->>'posted_at' ~ '^\d{4}-\d{2}-\d{2}' then least((it->>'posted_at')::timestamptz, now()) end,
      score, case when jsonb_typeof(it->'trust') = 'object' then it->'trust' end)
    on conflict (source, source_id) do nothing;
    get diagnostics added = row_count;
    n := n + added;
  end loop;
  return n;
end $$;
revoke execute on function public.research_finder_save(text, jsonb) from public;
grant execute on function public.research_finder_save(text, jsonb) to anon, authenticated;

-- An admin discards found drafts: they are deleted and remembered, so the finder does not add them back.
create or replace function public.research_finder_discard(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  insert into public.research_finder_skip (source, source_id)
  select source, source_id from public.research_posts where id = any(p_ids) and status = 'draft' and source is not null
  on conflict do nothing;
  delete from public.research_posts where id = any(p_ids) and status = 'draft' and source is not null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.research_finder_discard(uuid[]) from public, anon;
grant execute on function public.research_finder_discard(uuid[]) to authenticated;

-- ============================================================
-- 5. Who sees and changes what
-- ============================================================
-- Students: published posts only. A found post must score 60 or above; a company-board role stops showing 3 days after
-- the board stops listing it.
drop policy if exists "Read research posts" on public.research_posts;
create policy "Read research posts" on public.research_posts for select to authenticated using (
  (status = 'published' and public.is_verified()
    and (source is null or (coalesce(trust_score, 0) >= 60 and (source = 'page' or last_seen_at > now() - interval '3 days'))))
  or author_id = auth.uid() or public.is_admin());
-- Only the finder (and admins) can mark a post as found, so nobody can pass off a post as "found".
drop policy if exists "Create research posts" on public.research_posts;
create policy "Create research posts" on public.research_posts for insert to authenticated with check (
  author_id = auth.uid() and public.can_post_research() and source is null);
drop policy if exists "Edit research posts" on public.research_posts;
create policy "Edit research posts" on public.research_posts for update to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.can_post_research()))
  with check (public.is_admin() or (author_id = auth.uid() and public.can_post_research() and source is null));

-- ============================================================
-- 6. Schedule (pg_cron): the finder once a day. The address is taken from the alert dispatcher's.
-- ============================================================
create or replace function public.schedule_research_jobs(p_site text) returns void
language plpgsql security definer set search_path = public as $$
declare j text;
begin
  for j in select jobname from cron.job where jobname like 'research-%' loop perform cron.unschedule(j); end loop;
  perform cron.schedule('research-finder', '0 1 * * *', format(   -- 01:00 UTC = 06:30 IST, once a day
    $c$select net.http_post(url := %L, headers := jsonb_build_object('content-type', 'application/json', 'x-job-secret', (select value from public.app_private where key = 'job_secret')), body := '{"step":"find"}'::jsonb, timeout_milliseconds := 55000)$c$,
    rtrim(p_site, '/') || '/api/jobs/research'));
end $$;
revoke execute on function public.schedule_research_jobs(text) from public, anon, authenticated;

do $$
declare site text;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    select substring(command from 'url := ''(https?://[^'']+)/api/jobs/dispatch''') into site from cron.job where jobname = 'campuscast-dispatch' limit 1;
    if site is not null then perform public.schedule_research_jobs(site);
    else raise notice 'Alerts are not set up yet, so the research finder was not scheduled. Run: select public.schedule_research_jobs(''https://your-site'');';
    end if;
  end if;
end $$;
