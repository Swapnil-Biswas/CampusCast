-- Stage 33: club pages, club updates, and sign-ups (recruitment and event registration) on CampusCast. Safe to re-run.
-- Run after setup.sql, dashboard-1-engine.sql, dashboard-3-official.sql, dashboard-5-alerts.sql and dashboard-13-events.sql.
--
--   * Every verified student can see every club's page, its follower count, its updates and its open sign-up forms.
--   * A club's leads (club_admins) and central admins edit the club's page. Leads cannot rename their club.
--   * Leads post short updates. An update may carry one Instagram or LinkedIn post, shown with that site's own embed.
--     Followers get a notice in the bell unless they turned club notices off.
--   * Sign-up forms: a recruitment drive for the club, or registration for an event. Students fill them in on CampusCast.
--     The answers, with the student's name, USN, branch, year and college email, are seen only by that club's leads
--     and central admins (and by the student who sent them). Nobody else.

-- ============================================================
-- 1. More about each club
-- ============================================================
alter table public.clubs add column if not exists category text not null default 'other';
alter table public.clubs add column if not exists about text;
alter table public.clubs add column if not exists logo_path text;          -- in the club-media bucket: <club id>/logo-<n>.<ext>
alter table public.clubs add column if not exists banner_path text;
alter table public.clubs add column if not exists instagram_url text;
alter table public.clubs add column if not exists linkedin_url text;
alter table public.clubs add column if not exists website_url text;
alter table public.clubs add column if not exists whatsapp_url text;
alter table public.clubs add column if not exists contact_email text;
alter table public.clubs add column if not exists contact_phone text;
alter table public.clubs add column if not exists faculty_coordinator text;
alter table public.clubs add column if not exists faculty_email text;
alter table public.clubs add column if not exists team jsonb not null default '[]';   -- [{ "role": "President", "name": "..." }]
alter table public.clubs add column if not exists join_info text;           -- how and when to join
alter table public.clubs add column if not exists meeting_place text;
alter table public.clubs add column if not exists meeting_time text;
alter table public.clubs add column if not exists founded smallint;
alter table public.clubs add column if not exists updated_at timestamptz not null default now();
alter table public.clubs add column if not exists banner_pos smallint not null default 40;   -- which part of the banner shows: 0 top, 100 bottom
alter table public.clubs add column if not exists banner_fit text not null default 'cover';    -- cover: fill the banner, contain: show the whole photo

do $$
declare c record;
begin
  for c in select * from (values
    ('clubs_category_check', $c$check (category in ('technical', 'society', 'cultural', 'arts', 'sports', 'social', 'entrepreneurship', 'other'))$c$),
    ('clubs_text_check', $c$check (char_length(coalesce(about, '')) <= 4000
       and char_length(coalesce(join_info, '')) <= 1500 and char_length(coalesce(meeting_place, '')) <= 120 and char_length(coalesce(meeting_time, '')) <= 120
       and char_length(coalesce(faculty_coordinator, '')) <= 120)$c$),
    ('clubs_links_check', $c$check ((instagram_url is null or instagram_url ~* '^https://(www\.)?instagram\.com/[^ ]+$')
       and (linkedin_url is null or linkedin_url ~* '^https://([a-z]+\.)?linkedin\.com/[^ ]+$')
       and (whatsapp_url is null or whatsapp_url ~* '^https://(chat\.whatsapp\.com|wa\.me|whatsapp\.com/channel)/[^ ]+$')
       and (website_url is null or website_url ~* '^https?://[^ ]+$'))$c$),
    ('clubs_contact_check', $c$check ((contact_phone is null or contact_phone ~ '^[0-9+() -]{7,20}$')
       and (contact_email is null or contact_email ~ '^[^@ ]+@[^@ ]+\.[^@ ]+$') and (faculty_email is null or faculty_email ~ '^[^@ ]+@[^@ ]+\.[^@ ]+$'))$c$),
    ('clubs_team_check', $c$check (jsonb_typeof(team) = 'array' and jsonb_array_length(team) <= 30 and pg_column_size(team) <= 8000)$c$),
    ('clubs_banner_check', $c$check (banner_pos between 0 and 100 and banner_fit in ('cover', 'contain'))$c$),
    ('clubs_founded_check', $c$check (founded is null or founded between 1946 and 2100)$c$),
    ('clubs_media_check', $c$check ((logo_path is null or logo_path like id::text || '/%') and (banner_path is null or banner_path like id::text || '/%'))$c$)
  ) as t(name, body)
  loop
    if not exists (select 1 from pg_constraint where conname = c.name and conrelid = 'public.clubs'::regclass) then
      execute format('alter table public.clubs add constraint %I %s', c.name, c.body);
    end if;
  end loop;
end $$;

-- Professional societies and chapters go under "society" the first time this runs (an admin can change any of them later).
update public.clubs set category = 'society'
  where category = 'other' and (name ~* '^(IEEE|IETE|ISTE|BMESI|ICE)\M' or name ~* '(society|chapter)$');
update public.clubs set category = 'technical'
  where category = 'other' and name ~* '(coding|genai|oscode|astra|ar/vr|yantra|robotics|access denied|node|motorheads|alterino)';
update public.clubs set category = 'cultural' where category = 'other' and name ~* '(dance|music|drama|theatre)';
update public.clubs set category = 'arts' where category = 'other' and name ~* '(photo|literary|art|film|media)';

-- A club's leads may edit its page. Only central admins add, rename or delete clubs.
drop policy if exists "Club leads edit their club" on public.clubs;
create policy "Club leads edit their club" on public.clubs for update to authenticated
  using (public.can_publish(id)) with check (public.can_publish(id));

create or replace function public.clubs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    new.name := old.name; new.slug := old.slug; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists clubs_guard on public.clubs;
create trigger clubs_guard before update on public.clubs for each row execute function public.clubs_guard();

-- Follower counts, for everyone (only the number, never who).
create or replace function public.club_stats() returns table (club_id uuid, followers integer)
language sql stable security definer set search_path = public as $$
  select c.id, (select count(*)::integer from public.club_follows f where f.club_id = c.id)
  from public.clubs c where public.is_verified()
$$;
grant execute on function public.club_stats() to authenticated;

-- The leads of a club, by name, for its page (a lead's email is never shown).
create or replace function public.club_leads(p_club uuid) returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select a.user_id, coalesce(p.full_name, 'A student') from public.club_admins a join public.profiles p on p.id = a.user_id
  where a.club_id = p_club and public.is_verified() order by p.full_name
$$;
grant execute on function public.club_leads(uuid) to authenticated;

-- A switch for club notices (new updates and new sign-up forms), per person.
alter table public.notification_prefs add column if not exists clubs boolean not null default true;

-- ============================================================
-- 2. Logos and banners
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-media', 'club-media', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_edit_club_media(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9-]+\.(jpg|png|webp)$'
     and public.can_publish(split_part(p_name, '/', 1)::uuid)
$$;
grant execute on function public.can_edit_club_media(text) to authenticated;

drop policy if exists "Club leads add club media" on storage.objects;
create policy "Club leads add club media" on storage.objects for insert to authenticated
  with check (bucket_id = 'club-media' and public.can_edit_club_media(name));
drop policy if exists "Club leads change club media" on storage.objects;
create policy "Club leads change club media" on storage.objects for update to authenticated
  using (bucket_id = 'club-media' and public.can_edit_club_media(name)) with check (bucket_id = 'club-media' and public.can_edit_club_media(name));
drop policy if exists "Club leads remove club media" on storage.objects;
create policy "Club leads remove club media" on storage.objects for delete to authenticated
  using (bucket_id = 'club-media' and public.can_edit_club_media(name));
drop policy if exists "Read club media" on storage.objects;
create policy "Read club media" on storage.objects for select to authenticated using (bucket_id = 'club-media');

-- ============================================================
-- 3. Club updates
-- ============================================================
create table if not exists public.club_posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null default auth.uid(),
  body text not null default '' check (char_length(body) <= 2000),
  embed_url text check (embed_url is null or embed_url ~* '^https://(www\.)?(instagram\.com/(p|reel|tv)/[A-Za-z0-9_-]+/?|linkedin\.com/(posts/[^ ?#]+|feed/update/urn:li:(share|activity|ugcPost):[0-9]+/?|embed/feed/update/urn:li:(share|activity|ugcPost):[0-9]+/?))$'),
  link_url text check (link_url is null or link_url ~* '^https?://[^ ]+$'),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(trim(body)) > 0 or embed_url is not null)
);
create index if not exists club_posts_club_idx on public.club_posts (club_id, created_at desc);
create index if not exists club_posts_recent_idx on public.club_posts (created_at desc);
alter table public.club_posts enable row level security;
drop policy if exists "Read club posts" on public.club_posts;
create policy "Read club posts" on public.club_posts for select to authenticated using (public.is_verified());
drop policy if exists "Club leads post" on public.club_posts;
create policy "Club leads post" on public.club_posts for insert to authenticated
  with check (author_id = auth.uid() and public.can_publish(club_id));
drop policy if exists "Club leads edit posts" on public.club_posts;
create policy "Club leads edit posts" on public.club_posts for update to authenticated
  using (public.can_publish(club_id)) with check (public.can_publish(club_id));
drop policy if exists "Club leads remove posts" on public.club_posts;
create policy "Club leads remove posts" on public.club_posts for delete to authenticated using (public.can_publish(club_id));

create or replace function public.club_posts_guard() returns trigger
language plpgsql as $$
begin
  new.club_id := old.club_id; new.author_id := old.author_id; new.created_at := old.created_at; new.updated_at := now();
  return new;
end $$;
drop trigger if exists club_posts_guard on public.club_posts;
create trigger club_posts_guard before update on public.club_posts for each row execute function public.club_posts_guard();

-- Tells a club's verified followers (who have club notices on), except the person who did it.
create or replace function public._tell_club_followers(p_club uuid, p_title text, p_body text, p_url text, p_ref uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, url, urgency, ref_id)
  select f.user_id, 'club', p_title, p_body, p_url, 3, p_ref
  from public.club_follows f join public.profiles p on p.id = f.user_id
  where f.club_id = p_club and p.status = 'verified' and f.user_id is distinct from auth.uid()
    and coalesce((select n.clubs from public.notification_prefs n where n.user_id = f.user_id), true)
$$;
revoke execute on function public._tell_club_followers(uuid, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.club_posts_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.clubs;
begin
  select * into c from public.clubs where id = new.club_id;
  perform public._tell_club_followers(c.id, c.name || ' posted an update',
    coalesce(nullif(left(trim(new.body), 140), ''), 'A new post'), '/dashboard/clubs/' || c.slug, new.id);
  return new;
end $$;
drop trigger if exists club_posts_alert on public.club_posts;
create trigger club_posts_alert after insert on public.club_posts for each row execute function public.club_posts_alert();

-- ============================================================
-- 4. Sign-up forms: recruitment and event registration
-- ============================================================
create table if not exists public.club_forms (
  id uuid primary key default gen_random_uuid(),
  club_id uuid references public.clubs (id) on delete cascade,     -- null only for an event that no club runs
  kind text not null check (kind in ('recruitment', 'event')),
  event_id uuid references public.events (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 140),
  intro text check (char_length(intro) <= 3000),
  questions jsonb not null default '[]',      -- [{ id, label, type: short|long|choice|yesno, options: [], required }]
  status text not null default 'open' check (status in ('draft', 'open', 'closed')),
  closes_at timestamptz,
  capacity integer check (capacity is null or capacity between 1 and 100000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'event') = (event_id is not null)),
  check (kind = 'event' or club_id is not null),
  check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 25 and pg_column_size(questions) <= 20000)
);
create unique index if not exists club_forms_event_idx on public.club_forms (event_id) where event_id is not null;
create index if not exists club_forms_club_idx on public.club_forms (club_id, created_at desc);
alter table public.club_forms enable row level security;

create or replace function public.can_manage_form(p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (p_club is not null and public.can_publish(p_club))
$$;
grant execute on function public.can_manage_form(uuid) to authenticated;

drop policy if exists "Read club forms" on public.club_forms;
create policy "Read club forms" on public.club_forms for select to authenticated
  using ((public.is_verified() and status <> 'draft') or public.can_manage_form(club_id));
drop policy if exists "Manage club forms" on public.club_forms;
create policy "Manage club forms" on public.club_forms for all to authenticated
  using (public.can_manage_form(club_id)) with check (public.can_manage_form(club_id));

-- An event's form always belongs to the event's club, and the person must be allowed to manage that event.
create or replace function public.club_forms_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare e public.events;
begin
  if tg_op = 'UPDATE' then
    new.kind := old.kind; new.event_id := old.event_id; new.club_id := old.club_id;
    new.created_by := old.created_by; new.created_at := old.created_at;
  elsif new.kind = 'event' then
    select * into e from public.events where id = new.event_id;
    if not found then raise exception 'That event was not found.'; end if;
    new.club_id := e.club_id;
    if not public.can_manage_form(new.club_id) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists club_forms_guard on public.club_forms;
create trigger club_forms_guard before insert or update on public.club_forms for each row execute function public.club_forms_guard();

-- Followers hear when their club starts recruiting.
create or replace function public.club_forms_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.clubs;
begin
  if new.kind = 'recruitment' and new.status = 'open' and (tg_op = 'INSERT' or old.status = 'draft') then
    select * into c from public.clubs where id = new.club_id;
    perform public._tell_club_followers(c.id, c.name || ' is recruiting', new.title, '/dashboard/clubs/forms/' || new.id, new.id);
  end if;
  return new;
end $$;
drop trigger if exists club_forms_alert on public.club_forms;
create trigger club_forms_alert after insert or update on public.club_forms for each row execute function public.club_forms_alert();

create table if not exists public.club_form_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.club_forms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 40000),
  status text not null check (status in ('applied', 'registered', 'waitlist', 'shortlisted', 'selected', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (form_id, user_id)
);
create index if not exists club_form_responses_form_idx on public.club_form_responses (form_id, created_at);
alter table public.club_form_responses enable row level security;
-- No insert, update or delete rules: students go through submit_club_form / withdraw_club_form, leads through
-- set_club_form_status. A student reads only their own; leads read their club's.
drop policy if exists "Read form responses" on public.club_form_responses;
create policy "Read form responses" on public.club_form_responses for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.club_forms f where f.id = form_id and public.can_manage_form(f.club_id)));

create or replace function public.club_form_counts(p_form uuid) returns table (taken integer, waiting integer)
language sql stable security definer set search_path = public as $$
  select (select count(*)::integer from public.club_form_responses where form_id = p_form and status <> 'waitlist' and status <> 'rejected'),
         (select count(*)::integer from public.club_form_responses where form_id = p_form and status = 'waitlist')
  where public.is_verified()
$$;
grant execute on function public.club_form_counts(uuid) to authenticated;

-- Sends (or changes) the signed-in student's answers. Returns the status: applied, registered or waitlist.
create or replace function public.submit_club_form(p_form uuid, p_answers jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare f public.club_forms; q jsonb; v text; clean jsonb := '{}'; was text; st text; taken integer;
begin
  if not public.is_verified() then raise exception 'Only verified students can sign up.' using errcode = '42501'; end if;
  select * into f from public.club_forms where id = p_form for update;
  if not found or f.status = 'draft' then raise exception 'This form was not found.'; end if;
  if f.status = 'closed' or (f.closes_at is not null and f.closes_at < now()) then raise exception 'This form is closed.'; end if;
  if jsonb_typeof(coalesce(p_answers, '{}')) <> 'object' then raise exception 'Answers must be a list.'; end if;

  for q in select * from jsonb_array_elements(f.questions) loop
    v := left(trim(coalesce(p_answers ->> (q ->> 'id'), '')), case when q ->> 'type' = 'long' then 2000 else 300 end);
    if v = '' and coalesce((q ->> 'required')::boolean, false) then
      raise exception 'Please answer: %', q ->> 'label';
    end if;
    if v <> '' and q ->> 'type' = 'choice' and not (coalesce(q -> 'options', '[]') ? v) then
      raise exception 'Pick one of the choices for: %', q ->> 'label';
    end if;
    if v <> '' and q ->> 'type' = 'yesno' and v not in ('Yes', 'No') then
      raise exception 'Answer Yes or No for: %', q ->> 'label';
    end if;
    if v <> '' then clean := clean || jsonb_build_object(q ->> 'id', v); end if;
  end loop;

  select status into was from public.club_form_responses where form_id = p_form and user_id = auth.uid();
  if was is not null then
    update public.club_form_responses set answers = clean, updated_at = now() where form_id = p_form and user_id = auth.uid();
    return was;
  end if;

  if f.kind = 'recruitment' then st := 'applied';
  else
    select count(*) into taken from public.club_form_responses where form_id = p_form and status = 'registered';
    st := case when f.capacity is null or taken < f.capacity then 'registered' else 'waitlist' end;
  end if;
  insert into public.club_form_responses (form_id, user_id, answers, status) values (p_form, auth.uid(), clean, st);
  return st;
end $$;
grant execute on function public.submit_club_form(uuid, jsonb) to authenticated;

-- Takes back the student's sign-up. For an event, the first person waiting gets the place.
create or replace function public.withdraw_club_form(p_form uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f public.club_forms; was text; nxt uuid;
begin
  select * into f from public.club_forms where id = p_form for update;
  if not found then return; end if;
  delete from public.club_form_responses where form_id = p_form and user_id = auth.uid() returning status into was;
  if was = 'registered' and f.kind = 'event' then
    select user_id into nxt from public.club_form_responses where form_id = p_form and status = 'waitlist' order by created_at, user_id limit 1;
    if nxt is not null then
      update public.club_form_responses set status = 'registered', updated_at = now() where form_id = p_form and user_id = nxt;
      insert into public.notifications (user_id, kind, title, body, url, urgency, ref_id)
      values (nxt, 'club', 'You have a place: ' || f.title, 'Someone left, so you moved up from the waiting list.', '/dashboard/clubs/forms/' || f.id, 2, f.id);
    end if;
  end if;
end $$;
grant execute on function public.withdraw_club_form(uuid) to authenticated;

-- Leads move people along: shortlisted, selected, rejected (recruitment) or registered / waitlist (events).
create or replace function public.set_club_form_status(p_response uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.club_form_responses; f public.club_forms; c text; msg text;
begin
  select * into r from public.club_form_responses where id = p_response;
  if not found then raise exception 'That sign-up was not found.'; end if;
  select * into f from public.club_forms where id = r.form_id;
  if not public.can_manage_form(f.club_id) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if (f.kind = 'recruitment' and p_status not in ('applied', 'shortlisted', 'selected', 'rejected'))
     or (f.kind = 'event' and p_status not in ('registered', 'waitlist', 'rejected')) then
    raise exception 'That status does not fit this form.';
  end if;
  if p_status = r.status then return; end if;
  update public.club_form_responses set status = p_status, updated_at = now() where id = p_response;
  select name into c from public.clubs where id = f.club_id;
  msg := case p_status
    when 'shortlisted' then 'You are shortlisted. The club will tell you what comes next.'
    when 'selected' then 'You are selected. Welcome aboard!'
    when 'rejected' then case when f.kind = 'event' then 'Your registration was not accepted.' else 'Thank you for applying. You were not selected this time.' end
    when 'registered' then 'You have a place.'
    else null end;
  if msg is not null then
    insert into public.notifications (user_id, kind, title, body, url, urgency, ref_id)
    values (r.user_id, 'club', coalesce(c || ': ', '') || f.title, msg, '/dashboard/clubs/forms/' || f.id, 2, f.id);
  end if;
end $$;
grant execute on function public.set_club_form_status(uuid, text) to authenticated;

-- Everyone who signed up, with their name, USN, branch, year and college email. Leads of the club and admins only.
create or replace function public.club_form_entries(p_form uuid)
returns table (id uuid, user_id uuid, full_name text, usn text, branch text, year smallint, email text, answers jsonb, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare f public.club_forms;
begin
  select * into f from public.club_forms where club_forms.id = p_form;
  if not found or not public.can_manage_form(f.club_id) then raise exception 'Not allowed.' using errcode = '42501'; end if;
  return query
    select r.id, r.user_id, p.full_name, p.usn, p.branch, p.year, p.email, r.answers, r.status, r.created_at
    from public.club_form_responses r join public.profiles p on p.id = r.user_id
    where r.form_id = p_form order by r.created_at;
end $$;
grant execute on function public.club_form_entries(uuid) to authenticated;
