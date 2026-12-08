-- Stage 34: the internship finder. Safe to re-run.
-- Run after dashboard-16-research-internships.sql, dashboard-17-opportunity-reading.sql and dashboard-5-alerts.sql
-- (it uses the job secret from there).
--
-- 1. Once a day a job reads public internship listings: Unstop's public internship feed, and the job boards of companies
--    on the admins' list (Greenhouse, Lever and Ashby: the companies' own hiring pages). It keeps only TECH and ENGINEERING
--    internships for engineering students, in India or remote and open worldwide. Each one gets a trust score (0 to 100)
--    with its reasons, and is saved as a DRAFT. Students see nothing until an admin publishes it.
--    The company list starts with big tech companies, Y Combinator startups, Indian tech startups and mid-sized tech
--    companies; admins add and remove companies on the "Post an internship" page.
-- 2. Internships from a company's job board have no deadline: students stop seeing one 3 days after it leaves the board.
--    Nothing is deleted.

-- ============================================================
-- 1. Where a found internship came from, and its trust score
-- ============================================================
alter table public.internships add column if not exists source text;          -- unstop | greenhouse | lever | ashby; null = posted by a person
alter table public.internships add column if not exists source_id text;       -- the listing's own id, so the same one is never added twice
alter table public.internships add column if not exists found_at timestamptz;
alter table public.internships add column if not exists last_seen_at timestamptz;   -- the last daily search that still found it
alter table public.internships add column if not exists posted_at timestamptz;      -- when the listing site says it was posted
alter table public.internships add column if not exists trust_score integer;
alter table public.internships add column if not exists trust jsonb;          -- { checks: [{ key, ok, points, label }], flags: [{ key, points, label }] }
alter table public.internships add column if not exists website text;        -- the company's own website, when the listing shows it

-- A found internship has no author (no person wrote it). Every other post still must have one.
alter table public.internships alter column author_id drop not null;

do $$
begin
  -- re-created each run, so a newer list of sources replaces an older one
  alter table public.internships drop constraint if exists internships_finder_check;
  alter table public.internships add constraint internships_finder_check check (
    (source is null and source_id is null and author_id is not null)
    or (source in ('unstop', 'greenhouse', 'lever', 'ashby') and source_id is not null and char_length(source_id) <= 120));
  alter table public.internships drop constraint if exists internships_website_check;
  alter table public.internships add constraint internships_website_check check (website is null or (website ~* '^https://[^[:space:]]+$' and char_length(website) <= 200));
  alter table public.internships drop constraint if exists internships_trust_check;
  alter table public.internships add constraint internships_trust_check check (trust_score is null or trust_score between 0 and 100);
  if not exists (select 1 from pg_constraint where conname = 'internships_source_unique' and conrelid = 'public.internships'::regclass) then
    alter table public.internships add constraint internships_source_unique unique (source, source_id);
  end if;
end $$;

-- Listings an admin discarded: the finder never adds them again.
create table if not exists public.internship_finder_skip (
  source text not null,
  source_id text not null,
  skipped_at timestamptz not null default now(),
  primary key (source, source_id)
);
alter table public.internship_finder_skip enable row level security;   -- no policies: only the functions below touch it

-- ============================================================
-- 2. The companies whose own job boards are read (admins keep this list)
-- ============================================================
create table if not exists public.internship_finder_companies (
  id bigint generated always as identity primary key,
  ats text not null,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  name text not null check (char_length(name) between 2 and 120),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (ats, slug)
);
alter table public.internship_finder_companies add column if not exists kind text;   -- top | yc | startup | mid
do $$
begin
  alter table public.internship_finder_companies drop constraint if exists internship_finder_companies_ats_check;
  alter table public.internship_finder_companies add constraint internship_finder_companies_ats_check check (ats in ('greenhouse', 'lever', 'ashby'));
  alter table public.internship_finder_companies drop constraint if exists internship_finder_companies_kind_check;
  alter table public.internship_finder_companies add constraint internship_finder_companies_kind_check check (kind is null or kind in ('top', 'yc', 'startup', 'mid'));
end $$;
grant update (kind) on public.internship_finder_companies to authenticated;
alter table public.internship_finder_companies enable row level security;
revoke all on public.internship_finder_companies from anon;
grant select, insert, delete on public.internship_finder_companies to authenticated;
drop policy if exists "Admins read finder companies" on public.internship_finder_companies;
create policy "Admins read finder companies" on public.internship_finder_companies for select to authenticated using (public.is_admin());
drop policy if exists "Admins add finder companies" on public.internship_finder_companies;
create policy "Admins add finder companies" on public.internship_finder_companies for insert to authenticated with check (public.is_admin());
drop policy if exists "Admins remove finder companies" on public.internship_finder_companies;
create policy "Admins remove finder companies" on public.internship_finder_companies for delete to authenticated using (public.is_admin());
drop policy if exists "Admins change finder companies" on public.internship_finder_companies;
create policy "Admins change finder companies" on public.internship_finder_companies for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Companies an admin removed: running this file again never puts them back. Adding one again clears it from here.
create table if not exists public.internship_finder_companies_removed (
  ats text not null,
  slug text not null,
  removed_at timestamptz not null default now(),
  primary key (ats, slug)
);
alter table public.internship_finder_companies_removed enable row level security;   -- no policies: only the triggers below touch it
create or replace function public._internship_company_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.internship_finder_companies_removed (ats, slug) values (old.ats, old.slug) on conflict do nothing;
    return old;
  end if;
  delete from public.internship_finder_companies_removed where ats = new.ats and slug = new.slug;
  return new;
end $$;
revoke execute on function public._internship_company_removed() from public, anon, authenticated;
drop trigger if exists internship_company_removed on public.internship_finder_companies;
create trigger internship_company_removed after insert or delete on public.internship_finder_companies
  for each row execute function public._internship_company_removed();

-- ============================================================
-- 3. A record of every search (when, by whom, what each site gave, how many were added)
-- ============================================================
create table if not exists public.internship_finder_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  trigger text not null check (trigger in ('daily', 'admin')),
  ran_by uuid references auth.users (id) on delete set null,
  found integer not null default 0,
  added integer not null default 0,
  report jsonb not null default '{}',          -- per site: a number found, or "error: ..."
  seconds numeric(6, 1)
);
create index if not exists internship_finder_runs_at_idx on public.internship_finder_runs (ran_at desc);
alter table public.internship_finder_runs enable row level security;
drop policy if exists "Admins read internship finder runs" on public.internship_finder_runs;
create policy "Admins read internship finder runs" on public.internship_finder_runs for select to authenticated using (public.is_admin());

-- The starting list (boards checked on 2026-12-08). Added again when this file is run, except a company an admin removed.
-- top = big tech companies · yc = Y Combinator startups · startup = tech startups · mid = mid-sized tech companies.
-- Big tech companies mostly list US internships; the finder keeps only their roles in India or remote worldwide.
insert into public.internship_finder_companies (ats, slug, name, kind)
select v.ats, v.slug, v.name, v.kind from (values
  ('greenhouse', 'databricks', 'Databricks', 'top'), ('greenhouse', 'stripe', 'Stripe', 'top'), ('greenhouse', 'cloudflare', 'Cloudflare', 'top'),
  ('greenhouse', 'mongodb', 'MongoDB', 'top'), ('greenhouse', 'rubrik', 'Rubrik', 'top'), ('greenhouse', 'coinbase', 'Coinbase', 'top'),
  ('greenhouse', 'datadog', 'Datadog', 'top'), ('greenhouse', 'samsara', 'Samsara', 'top'), ('greenhouse', 'zscaler', 'Zscaler', 'top'),
  ('greenhouse', 'okta', 'Okta', 'top'), ('greenhouse', 'twilio', 'Twilio', 'top'), ('greenhouse', 'elastic', 'Elastic', 'top'),
  ('greenhouse', 'purestorage', 'Pure Storage', 'top'), ('greenhouse', 'gitlab', 'GitLab', 'top'), ('greenhouse', 'canonical', 'Canonical', 'top'),
  ('lever', 'paytm', 'Paytm', 'top'),
  ('greenhouse', 'groww', 'Groww', 'yc'), ('lever', 'meesho', 'Meesho', 'yc'), ('lever', 'fampay', 'FamPay', 'yc'),
  ('ashby', 'posthog', 'PostHog', 'yc'), ('ashby', 'supabase', 'Supabase', 'yc'), ('ashby', 'replit', 'Replit', 'yc'),
  ('ashby', 'plane', 'Plane', 'yc'), ('ashby', 'airbyte', 'Airbyte', 'yc'), ('greenhouse', 'fivetran', 'Fivetran', 'yc'),
  ('ashby', 'zapier', 'Zapier', 'yc'), ('greenhouse', 'scaleai', 'Scale AI', 'yc'),
  ('ashby', 'sarvam', 'Sarvam AI', 'startup'), ('ashby', 'atlan', 'Atlan', 'startup'), ('lever', 'cred', 'CRED', 'startup'),
  ('ashby', 'clickhouse', 'ClickHouse', 'startup'), ('ashby', 'n8n', 'n8n', 'startup'),
  ('greenhouse', 'inmobi', 'InMobi', 'mid'), ('greenhouse', 'druva', 'Druva', 'mid'), ('greenhouse', 'sigmoid', 'Sigmoid', 'mid'),
  ('lever', 'mindtickle', 'Mindtickle', 'mid'), ('lever', 'zeta', 'Zeta', 'mid')
) as v(ats, slug, name, kind)
where not exists (select 1 from public.internship_finder_companies_removed r where r.ats = v.ats and r.slug = v.slug)
on conflict (ats, slug) do update set kind = coalesce(public.internship_finder_companies.kind, excluded.kind);

-- The company list for the daily job (which has the job secret, not an admin's sign-in).
create or replace function public.internship_finder_boards(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb;
begin
  if not (public._job_ok(coalesce(p_secret, '')) or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('ats', ats, 'slug', slug, 'name', name, 'kind', kind) order by name), '[]') into out
  from (select * from public.internship_finder_companies order by name limit 200) c;
  return out;
end $$;
revoke execute on function public.internship_finder_boards(text) from public;
grant execute on function public.internship_finder_boards(text) to anon, authenticated;

create or replace function public.internship_finder_log(p_secret text, p_found integer, p_added integer, p_report jsonb, p_seconds numeric) returns void
language plpgsql security definer set search_path = public as $$
declare job boolean := public._job_ok(coalesce(p_secret, ''));
begin
  if not (job or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  insert into public.internship_finder_runs (trigger, ran_by, found, added, report, seconds)
  values (case when job then 'daily' else 'admin' end, case when job then null else auth.uid() end,
    greatest(coalesce(p_found, 0), 0), greatest(coalesce(p_added, 0), 0),
    case when jsonb_typeof(p_report) = 'object' then p_report else '{}' end, least(greatest(coalesce(p_seconds, 0), 0), 9999));
  delete from public.internship_finder_runs where ran_at < now() - interval '90 days';
end $$;
revoke execute on function public.internship_finder_log(text, integer, integer, jsonb, numeric) from public;
grant execute on function public.internship_finder_log(text, integer, integer, jsonb, numeric) to anon, authenticated;

-- ============================================================
-- 4. Saving what the finder found (as drafts)
-- ============================================================
-- Called by the daily job (with the job secret) or by an admin pressing "Find internships now".
-- p_items: [{ source, source_id, source_url, title, organiser, description, stipend_amount, stipend_note, duration, work_mode,
--             location, eligibility, deadline (YYYY-MM-DD), how_to_apply, link, website, posted_at, trust_score, trust }]
-- A listing already saved is only marked as seen again. Skipped: anything an admin discarded, the same role at the same
-- company as an internship already here, and anything whose deadline has passed. Returns how many drafts were added.
create or replace function public.internship_finder_save(p_secret text, p_items jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare it jsonb; n integer := 0; t text; org text; sid text; added integer; dl date; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not (public._job_ok(coalesce(p_secret, '')) or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' then return 0; end if;
  for it in select value from jsonb_array_elements(p_items) limit 400 loop
    t := left(btrim(coalesce(it->>'title', '')), 160);
    org := left(btrim(coalesce(it->>'organiser', '')), 160);
    sid := left(btrim(coalesce(it->>'source_id', '')), 120);
    continue when char_length(t) < 3 or char_length(org) < 2 or sid = ''
      or coalesce(it->>'source', '') not in ('unstop', 'greenhouse', 'lever', 'ashby');
    dl := case when it->>'deadline' ~ '^\d{4}-\d{2}-\d{2}$' then (it->>'deadline')::date end;
    -- seen again: keep it showing (a company board's listing is hidden 3 days after it is last seen)
    update public.internships set last_seen_at = now() where source = it->>'source' and source_id = sid;
    continue when found;
    continue when (dl is not null and dl < today)
      or exists (select 1 from public.internship_finder_skip s where s.source = it->>'source' and s.source_id = sid)
      or exists (select 1 from public.internships i where lower(btrim(i.title)) = lower(t) and lower(btrim(i.organiser)) = lower(org));
    insert into public.internships (
      author_id, status, title, organiser, description, stipend_amount, stipend_note, duration, work_mode, location, eligibility,
      deadline, how_to_apply, link, source_url, website, source, source_id, found_at, last_seen_at, posted_at, trust_score, trust)
    values (
      null, 'draft', t, org, nullif(left(it->>'description', 4000), ''),
      case when jsonb_typeof(it->'stipend_amount') = 'number' and (it->>'stipend_amount')::numeric between 0 and 10000000 then (it->>'stipend_amount')::numeric end,
      nullif(left(it->>'stipend_note', 200), ''), nullif(left(it->>'duration', 80), ''),
      case when it->>'work_mode' in ('onsite', 'remote', 'hybrid') then it->>'work_mode' end,
      nullif(left(it->>'location', 160), ''), nullif(left(it->>'eligibility', 1000), ''),
      dl, nullif(left(it->>'how_to_apply', 2000), ''),
      case when it->>'link' ~* '^https://[^[:space:]]+$' then left(it->>'link', 500) end,
      case when it->>'source_url' ~* '^https://[^[:space:]]+$' then left(it->>'source_url', 500) end,
      case when it->>'website' ~* '^https://[^[:space:]/]+/?$' then left(it->>'website', 200) end,
      it->>'source', sid, now(), now(),
      case when it->>'posted_at' ~ '^\d{4}-\d{2}-\d{2}' then least((it->>'posted_at')::timestamptz, now()) end,
      case when jsonb_typeof(it->'trust_score') = 'number' then least(greatest(round((it->>'trust_score')::numeric)::int, 0), 100) end,
      case when jsonb_typeof(it->'trust') = 'object' then it->'trust' end)
    on conflict (source, source_id) do nothing;
    get diagnostics added = row_count;
    n := n + added;
  end loop;
  return n;
end $$;
revoke execute on function public.internship_finder_save(text, jsonb) from public;
grant execute on function public.internship_finder_save(text, jsonb) to anon, authenticated;

-- An admin discards found drafts: they are deleted and remembered, so the finder does not add them back.
create or replace function public.internship_finder_discard(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  insert into public.internship_finder_skip (source, source_id)
  select source, source_id from public.internships where id = any(p_ids) and status = 'draft' and source is not null
  on conflict do nothing;
  delete from public.internships where id = any(p_ids) and status = 'draft' and source is not null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.internship_finder_discard(uuid[]) from public, anon;
grant execute on function public.internship_finder_discard(uuid[]) to authenticated;

-- ============================================================
-- 5. Who sees and changes what
-- ============================================================
-- Students: published posts only. A company-board internship stops showing 3 days after the board stops listing it.
drop policy if exists "Read internships" on public.internships;
create policy "Read internships" on public.internships for select to authenticated using (
  (status = 'published' and public.is_verified()
    and (source is null or source = 'unstop' or last_seen_at > now() - interval '3 days'))
  or author_id = auth.uid() or public.is_admin());
-- Only the finder (and admins) can mark a post as found on a listing site, so nobody can pass off a post as "found".
drop policy if exists "Create internships" on public.internships;
create policy "Create internships" on public.internships for insert to authenticated with check (
  author_id = auth.uid() and public.can_post_internships() and source is null);
drop policy if exists "Edit internships" on public.internships;
create policy "Edit internships" on public.internships for update to authenticated
  using (public.is_admin() or (author_id = auth.uid() and public.can_post_internships()))
  with check (public.is_admin() or (author_id = auth.uid() and public.can_post_internships() and source is null));

-- ============================================================
-- 6. Schedule (pg_cron): the finder once a day. The address is taken from the alert dispatcher's (scripts/setup-alerts.mjs).
-- ============================================================
-- Named internships-* (not campuscast-*) so re-running the alert setup does not remove it.
create or replace function public.schedule_internship_jobs(p_site text) returns void
language plpgsql security definer set search_path = public as $$
declare j text;
begin
  for j in select jobname from cron.job where jobname like 'internships-%' loop perform cron.unschedule(j); end loop;
  perform cron.schedule('internships-finder', '45 0 * * *', format(   -- 00:45 UTC = 06:15 IST, once a day
    $c$select net.http_post(url := %L, headers := jsonb_build_object('content-type', 'application/json', 'x-job-secret', (select value from public.app_private where key = 'job_secret')), body := '{"step":"find"}'::jsonb, timeout_milliseconds := 55000)$c$,
    rtrim(p_site, '/') || '/api/jobs/internships'));
end $$;
revoke execute on function public.schedule_internship_jobs(text) from public, anon, authenticated;

do $$
declare site text;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    select substring(command from 'url := ''(https?://[^'']+)/api/jobs/dispatch''') into site from cron.job where jobname = 'campuscast-dispatch' limit 1;
    if site is not null then perform public.schedule_internship_jobs(site);
    else raise notice 'Alerts are not set up yet, so the internship finder was not scheduled. Run: select public.schedule_internship_jobs(''https://your-site'');';
    end if;
  end if;
end $$;
