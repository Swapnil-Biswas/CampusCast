-- Stage 30: each student's own home board (which widgets, where, how big), so it follows them to any device.
-- Safe to re-run.
create table if not exists public.home_layouts (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  layout jsonb not null check (jsonb_typeof(layout) = 'array' and char_length(layout::text) <= 4000),
  updated_at timestamptz not null default now()
);
alter table public.home_layouts enable row level security;
revoke all on public.home_layouts from anon;
grant select, insert, update, delete on public.home_layouts to authenticated;

-- Only the student themself can see or change their board.
drop policy if exists "Own home board" on public.home_layouts;
create policy "Own home board" on public.home_layouts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
