-- Stage 32: the hackathon finder, and hiding hackathons once registration has closed. Safe to re-run.
-- Run after dashboard-8-hackathons.sql and dashboard-5-alerts.sql (it uses the job secret from there).
--
-- 1. Once a day a job reads public hackathon listings (Devfolio, Unstop, Hack4Hack, Devpost, HackerEarth), keeps the ones in India or online
--    whose registration is still open, and saves each as a DRAFT. Nothing reaches students until an admin ticks it and
--    presses Publish on the "Post a hackathon" page.
-- 2. 24 hours after a hackathon's registration closes, students no longer see it. It is NOT deleted: it stays in the
--    database, and admins still see it.

-- ============================================================
-- 1. Where a found hackathon came from
-- ============================================================
alter table public.hackathons add column if not exists source text;        -- devfolio | devpost | hackerearth | unstop | hack4hack; null = posted by a person
alter table public.hackathons add column if not exists source_id text;     -- the listing's own id, so the same one is never added twice
alter table public.hackathons add column if not exists source_url text;    -- the listing page
alter table public.hackathons add column if not exists found_at timestamptz;

do $$
begin
  -- re-created each run, so a newer list of sources replaces an older one
  alter table public.hackathons drop constraint if exists hackathons_source_check;
  alter table public.hackathons add constraint hackathons_source_check check (
    (source is null and source_id is null) or (source in ('devfolio', 'devpost', 'hackerearth', 'unstop', 'hack4hack') and source_id is not null));
  if not exists (select 1 from pg_constraint where conname = 'hackathons_source_unique' and conrelid = 'public.hackathons'::regclass) then
    alter table public.hackathons add constraint hackathons_source_unique unique (source, source_id);
  end if;
end $$;

-- Listings an admin discarded: the finder never adds them again.
create table if not exists public.hackathon_finder_skip (
  source text not null,
  source_id text not null,
  skipped_at timestamptz not null default now(),
  primary key (source, source_id)
);
alter table public.hackathon_finder_skip enable row level security;   -- no policies: only the functions below touch it

-- ============================================================
-- 2. Saving what the finder found (as drafts)
-- ============================================================
-- Called by the daily job (with the job secret) or by an admin pressing "Find hackathons now".
-- p_items: [{ source, source_id, source_url, title, tagline, description, theme, mode, location, organizer_name,
--             registration_opens_at, deadline, starts_at, ends_at, team_min, team_max, prize, link, website_url, tracks,
--             contact_email, finder: { text, image, sponsors, exact } }]
-- finder.text is the listing's own words, kept so the details can be filled in later without reading the site again.
-- Skips anything already saved from the same listing, anything with the same name as a hackathon already here, and
-- anything whose registration has already closed. Returns how many drafts were added.
create or replace function public.hackathon_finder_save(p_secret text, p_items jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare it jsonb; n integer := 0; t text; added integer;
begin
  if not (public._job_ok(coalesce(p_secret, '')) or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' then return 0; end if;
  for it in select value from jsonb_array_elements(p_items) limit 300 loop
    t := left(btrim(coalesce(it->>'title', '')), 140);
    continue when char_length(t) < 3
      or coalesce(it->>'source', '') not in ('devfolio', 'devpost', 'hackerearth', 'unstop', 'hack4hack') or coalesce(it->>'source_id', '') = ''
      or (it->>'deadline') is null or (it->>'deadline')::timestamptz <= now()
      or exists (select 1 from public.hackathons h where lower(btrim(h.title)) = lower(t))
      or exists (select 1 from public.hackathon_finder_skip s where s.source = it->>'source' and s.source_id = left(it->>'source_id', 120));
    insert into public.hackathons (
      title, tagline, description, theme, mode, location, organizer_name, registration_opens_at, deadline, starts_at, ends_at,
      team_min, team_max, prize, link, website_url, tracks, contact_email, fee_amount, prize_amount, prize_breakdown, details, status, club_id, created_by, source, source_id, source_url, found_at)
    values (
      t, nullif(left(it->>'tagline', 160), ''), nullif(left(it->>'description', 4000), ''),
      coalesce(nullif(left(it->>'theme', 80), ''), 'Open innovation'),
      case when it->>'mode' in ('online', 'offline', 'hybrid') then it->>'mode' else 'online' end,
      nullif(left(it->>'location', 200), ''), nullif(left(it->>'organizer_name', 120), ''),
      case when (it->>'registration_opens_at')::timestamptz <= (it->>'deadline')::timestamptz then (it->>'registration_opens_at')::timestamptz end,
      (it->>'deadline')::timestamptz,
      (it->>'starts_at')::timestamptz,
      case when (it->>'ends_at')::timestamptz >= coalesce((it->>'starts_at')::timestamptz, '-infinity') then (it->>'ends_at')::timestamptz end,
      least(greatest(coalesce((it->>'team_min')::int, 1), 1), 10),
      least(greatest(coalesce((it->>'team_max')::int, 4), coalesce((it->>'team_min')::int, 1), 1), 10),
      nullif(left(it->>'prize', 200), ''),
      case when it->>'link' ~* '^https?://' then left(it->>'link', 500) end,
      case when it->>'website_url' ~* '^https?://' then left(it->>'website_url', 500) end,
      coalesce((select array_agg(left(x, 60)) from (select jsonb_array_elements_text(case when jsonb_typeof(it->'tracks') = 'array' then it->'tracks' else '[]' end) x limit 20) s), '{}'),
      case when it->>'contact_email' ~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' then left(it->>'contact_email', 120) end,
      case when jsonb_typeof(it->'fee_amount') = 'number' and (it->>'fee_amount')::numeric between 0 and 1e7 then (it->>'fee_amount')::numeric end,
      case when jsonb_typeof(it->'prize_amount') = 'number' and (it->>'prize_amount')::numeric between 0 and 1e9 then (it->>'prize_amount')::numeric end,
      case when jsonb_typeof(it->'prize_breakdown') = 'array' and jsonb_array_length(it->'prize_breakdown') <= 20 then it->'prize_breakdown' else '[]' end,
      jsonb_build_object('finder', case when jsonb_typeof(it->'finder') = 'object' then jsonb_build_object(
        'text', left(it->'finder'->>'text', 20000),
        'image', case when it->'finder'->>'image' ~* '^https://' then left(it->'finder'->>'image', 500) end,
        'sponsors', case when jsonb_typeof(it->'finder'->'sponsors') = 'array' then it->'finder'->'sponsors' else '[]' end,
        'exact', case when jsonb_typeof(it->'finder'->'exact') = 'array' then it->'finder'->'exact' else '[]' end,        'attempts', 0) else jsonb_build_object('attempts', 0) end),
      'draft', null, null,
      it->>'source', left(it->>'source_id', 120), case when it->>'source_url' ~* '^https?://' then left(it->>'source_url', 500) end, now())
    on conflict (source, source_id) do nothing;
    get diagnostics added = row_count;
    n := n + added;
  end loop;
  return n;
end $$;
revoke execute on function public.hackathon_finder_save(text, jsonb) from public;
grant execute on function public.hackathon_finder_save(text, jsonb) to anon, authenticated;

-- ============================================================
-- 2a. A record of every search (when, by whom, what each site gave, how many were added)
-- ============================================================
create table if not exists public.hackathon_finder_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  trigger text not null check (trigger in ('daily', 'admin')),
  ran_by uuid references auth.users (id) on delete set null,
  found integer not null default 0,
  added integer not null default 0,
  report jsonb not null default '{}',          -- per site: a number found, or "error: ..."
  seconds numeric(6, 1)
);
create index if not exists hackathon_finder_runs_at_idx on public.hackathon_finder_runs (ran_at desc);
alter table public.hackathon_finder_runs enable row level security;
drop policy if exists "Admins read finder runs" on public.hackathon_finder_runs;
create policy "Admins read finder runs" on public.hackathon_finder_runs for select to authenticated using (public.is_admin());

create or replace function public.hackathon_finder_log(p_secret text, p_found integer, p_added integer, p_report jsonb, p_seconds numeric) returns void
language plpgsql security definer set search_path = public as $$
declare job boolean := public._job_ok(coalesce(p_secret, ''));
begin
  if not (job or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  insert into public.hackathon_finder_runs (trigger, ran_by, found, added, report, seconds)
  values (case when job then 'daily' else 'admin' end, case when job then null else auth.uid() end,
    greatest(coalesce(p_found, 0), 0), greatest(coalesce(p_added, 0), 0),
    case when jsonb_typeof(p_report) = 'object' then p_report else '{}' end, least(greatest(coalesce(p_seconds, 0), 0), 9999));
  delete from public.hackathon_finder_runs where ran_at < now() - interval '90 days';
end $$;
revoke execute on function public.hackathon_finder_log(text, integer, integer, jsonb, numeric) from public;
grant execute on function public.hackathon_finder_log(text, integer, integer, jsonb, numeric) to anon, authenticated;

-- ============================================================
-- 2b. Filling in the details (the AI reads the official listing; only what is written there is kept)
-- ============================================================
-- Found drafts that still need their details: open, not filled yet, and tried fewer than 3 times.
create or replace function public.hackathon_finder_pending(p_secret text, p_limit integer default 3) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb;
begin
  if not (public._job_ok(coalesce(p_secret, '')) or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into out from (
    select id, title, source, source_id, source_url, mode, location, organizer_name, theme, tagline, description, venue_address,
      registration_opens_at, deadline, starts_at, ends_at, team_min, team_max, prize, prize_amount, fee_amount, eligibility,
      tracks, contact_name, contact_phone, contact_email, website_url, link, schedule, prize_breakdown, details
    from public.hackathons
    where status = 'draft' and source is not null and registration_closes > now()
      and details->'finder'->>'filledAt' is null and coalesce((details->'finder'->>'attempts')::int, 0) < 3
    order by registration_closes limit least(greatest(p_limit, 1), 20)
  ) x;
  return out;
end $$;
revoke execute on function public.hackathon_finder_pending(text, integer) from public;
grant execute on function public.hackathon_finder_pending(text, integer) to anon, authenticated;

-- Writes the details into a found DRAFT (never a published one, never one a person posted). Only the columns listed here
-- can be set; anything else in p_patch is ignored. p_finder is merged into details.finder (when it was filled, by which
-- model, where each field came from, or why it failed); p_details holds perks / rules / sponsors.
create or replace function public.hackathon_finder_fill(p_secret text, p_id uuid, p_patch jsonb, p_details jsonb, p_finder jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare h public.hackathons; r public.hackathons; patch jsonb;
  allowed text[] := array['tagline','description','theme','mode','location','organizer_name','venue_address','off_campus','venue_lat','venue_lng',
    'route_km','route_minutes','route_source','map_url','registration_opens_at','deadline','starts_at','ends_at','team_min','team_max','prize',
    'prize_amount','prize_breakdown','fee_amount','fee_note','eligibility','tracks','contact_name','contact_phone','contact_email','website_url','link','schedule'];
begin
  if not (public._job_ok(coalesce(p_secret, '')) or public.is_admin()) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into h from public.hackathons where id = p_id and status = 'draft' and source is not null for update;
  if not found then return false; end if;
  select coalesce(jsonb_object_agg(key, value), '{}') into patch from jsonb_each(coalesce(p_patch, '{}')) where key = any(allowed);
  r := jsonb_populate_record(h, patch);
  update public.hackathons set
    tagline = r.tagline, description = r.description, theme = r.theme, mode = r.mode, location = r.location, organizer_name = r.organizer_name,
    venue_address = r.venue_address, off_campus = r.off_campus, venue_lat = r.venue_lat, venue_lng = r.venue_lng, route_km = r.route_km,
    route_minutes = r.route_minutes, route_source = r.route_source, map_url = r.map_url, registration_opens_at = r.registration_opens_at,
    deadline = r.deadline, starts_at = r.starts_at, ends_at = r.ends_at, team_min = r.team_min, team_max = r.team_max, prize = r.prize,
    prize_amount = r.prize_amount, prize_breakdown = r.prize_breakdown, fee_amount = r.fee_amount, fee_note = r.fee_note,
    eligibility = r.eligibility, tracks = r.tracks, contact_name = r.contact_name, contact_phone = r.contact_phone,
    contact_email = r.contact_email, website_url = r.website_url, link = r.link, schedule = r.schedule,
    details = (coalesce(h.details, '{}') || case when jsonb_typeof(p_details) = 'object' then p_details - 'finder' - 'extraction' else '{}' end)
      || jsonb_build_object('finder', coalesce(h.details->'finder', '{}') || case when jsonb_typeof(p_finder) = 'object' then p_finder else '{}' end)
  where id = p_id;
  return true;
end $$;
revoke execute on function public.hackathon_finder_fill(text, uuid, jsonb, jsonb, jsonb) from public;
grant execute on function public.hackathon_finder_fill(text, uuid, jsonb, jsonb, jsonb) to anon, authenticated;

-- An admin discards found drafts: they are deleted and remembered, so the finder does not add them back.
create or replace function public.hackathon_finder_discard(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  insert into public.hackathon_finder_skip (source, source_id)
  select source, source_id from public.hackathons where id = any(p_ids) and status = 'draft' and source is not null
  on conflict do nothing;
  delete from public.hackathons where id = any(p_ids) and status = 'draft' and source is not null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.hackathon_finder_discard(uuid[]) from public, anon;
grant execute on function public.hackathon_finder_discard(uuid[]) to authenticated;

-- ============================================================
-- 3. Hiding a hackathon 24 hours after registration closes (it stays in the database)
-- ============================================================
-- "Registration closes" is the deadline, or the start time when there is no deadline (registration_closes, from stage 8).
-- Students stop seeing it 24 hours later. Nothing is deleted: admins and the club's admins still see it on the
-- "Post a hackathon" page, and the row, its poster and its interest counts are kept.
drop policy if exists "Read hackathons" on public.hackathons;
create policy "Read hackathons" on public.hackathons for select to authenticated using (
  (status in ('published', 'cancelled') and public.is_verified()
    and (registration_closes is null or registration_closes > now() - interval '24 hours'))
  or public.is_admin()
  or (club_id is not null and public.can_publish(club_id))
);

-- ============================================================
-- 4. Schedules (pg_cron): the finder once a day, the details every 10 minutes. The address is taken from the alert
--    dispatcher's (scripts/setup-alerts.mjs).
-- ============================================================
-- Named hackathons-* (not campuscast-*) so re-running the alert setup does not remove them.
create or replace function public.schedule_hackathon_jobs(p_site text) returns void
language plpgsql security definer set search_path = public as $$
declare j text;
begin
  for j in select jobname from cron.job where jobname like 'hackathons-%' loop perform cron.unschedule(j); end loop;
  perform cron.schedule('hackathons-finder', '30 0 * * *', format(   -- 00:30 UTC = 06:00 IST, once a day
    $c$select net.http_post(url := %L, headers := jsonb_build_object('content-type', 'application/json', 'x-job-secret', (select value from public.app_private where key = 'job_secret')), body := '{"step":"find"}'::jsonb, timeout_milliseconds := 55000)$c$,
    rtrim(p_site, '/') || '/api/jobs/hackathons'));
  -- Every 10 minutes, the details of up to 3 found drafts are filled in (the AI is slow, so a few at a time).
  perform cron.schedule('hackathons-details', '*/10 * * * *', format(
    $c$select net.http_post(url := %L, headers := jsonb_build_object('content-type', 'application/json', 'x-job-secret', (select value from public.app_private where key = 'job_secret')), body := '{"step":"details"}'::jsonb, timeout_milliseconds := 55000)$c$,
    rtrim(p_site, '/') || '/api/jobs/hackathons'));
end $$;
revoke execute on function public.schedule_hackathon_jobs(text) from public, anon, authenticated;

do $$
declare site text;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    select substring(command from 'url := ''(https?://[^'']+)/api/jobs/dispatch''') into site from cron.job where jobname = 'campuscast-dispatch' limit 1;
    if site is not null then perform public.schedule_hackathon_jobs(site);
    else raise notice 'Alerts are not set up yet, so the hackathon jobs were not scheduled. Run: select public.schedule_hackathon_jobs(''https://your-site'');';
    end if;
  end if;
end $$;
