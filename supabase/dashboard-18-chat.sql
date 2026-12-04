-- Direct messages between verified students (text only, realtime). Safe to re-run.
-- Run after setup.sql, dashboard-1 and dashboard-4 (it uses is_verified and is_blocked_pair).
--
--   * Any verified person can message any other verified person. No year rule applies to chat:
--     the year rules of dashboard-15 only decide who may mentor and who may ask for mentoring.
--   * A thread is one pair of people. Both sides see the same thread, and it disappears for both
--     while either side has blocked the other.
--   * Messages are text only, up to 1000 characters, and arrive live through Supabase Realtime.

-- ============================================================
-- 1. Threads and messages
-- ============================================================
create table if not exists public.direct_threads (
  id uuid primary key default gen_random_uuid(),
  low_id uuid not null references auth.users (id) on delete cascade,
  high_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint direct_threads_order check (low_id < high_id),
  constraint direct_threads_pair unique (low_id, high_id)
);

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.direct_threads (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists direct_messages_idx on public.direct_messages (thread_id, created_at);

alter table public.direct_threads enable row level security;
alter table public.direct_messages enable row level security;

-- May this person read and write in the thread? Only the two people in it, and only while neither has blocked the other.
create or replace function public.is_thread_member(p_thread uuid, p_uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.direct_threads t
    where t.id = p_thread and (t.low_id = p_uid or t.high_id = p_uid)
      and not public.is_blocked_pair(t.low_id, t.high_id))
$$;
revoke execute on function public.is_thread_member(uuid, uuid) from public, anon;
grant execute on function public.is_thread_member(uuid, uuid) to authenticated;

drop policy if exists "Read own threads" on public.direct_threads;
create policy "Read own threads" on public.direct_threads for select to authenticated using (public.is_thread_member(id));

drop policy if exists "Read own direct messages" on public.direct_messages;
create policy "Read own direct messages" on public.direct_messages for select to authenticated using (public.is_thread_member(thread_id));

drop policy if exists "Send in own thread" on public.direct_messages;
create policy "Send in own thread" on public.direct_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_thread_member(thread_id));

-- Threads are made only through open_direct_thread(), so the checks below always run.
revoke insert, update, delete on public.direct_threads from authenticated, anon;

-- ============================================================
-- 2. Opening a thread and listing them
-- ============================================================
-- Opens (or finds) the thread with another verified person and returns its id.
create or replace function public.open_direct_thread(p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tid uuid;
begin
  if me is null or not public.is_verified() then raise exception 'Only verified students can send messages.' using errcode = '42501'; end if;
  if p_other is null or p_other = me then raise exception 'Choose someone else to message.'; end if;
  if not exists (select 1 from public.profiles where id = p_other and status = 'verified') then
    raise exception 'That person is not on CampusCast yet.';
  end if;
  if public.is_blocked_pair(me, p_other) then raise exception 'You cannot message this person.' using errcode = '42501'; end if;

  insert into public.direct_threads (low_id, high_id)
  values (least(me, p_other), greatest(me, p_other))
  on conflict (low_id, high_id) do nothing;

  select id into tid from public.direct_threads where low_id = least(me, p_other) and high_id = greatest(me, p_other);
  return tid;
end $$;
revoke execute on function public.open_direct_thread(uuid) from public, anon;
grant execute on function public.open_direct_thread(uuid) to authenticated;

-- The signed-in person's threads, newest first, with the other person's name and the last message.
create or replace function public.my_direct_threads() returns table (
  thread_id uuid, other_id uuid, other_name text, last_body text, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id,
         case when t.low_id = auth.uid() then t.high_id else t.low_id end,
         coalesce(p.full_name, 'A student'),
         lm.body, lm.created_at
  from public.direct_threads t
  join public.profiles p on p.id = case when t.low_id = auth.uid() then t.high_id else t.low_id end
  left join lateral (
    select m.body, m.created_at from public.direct_messages m where m.thread_id = t.id order by m.created_at desc limit 1
  ) lm on true
  where public.is_thread_member(t.id)
  order by coalesce(lm.created_at, t.created_at) desc
$$;
revoke execute on function public.my_direct_threads() from public, anon;
grant execute on function public.my_direct_threads() to authenticated;

-- ============================================================
-- 3. Realtime
-- ============================================================
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'direct_messages') then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end $$;
