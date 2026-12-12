-- The ticks on the News page (subject news), per account.
--
-- The page works without this table: it keeps ticks in the browser and tries
-- the account when the table exists. Run this once in the Supabase SQL editor,
-- after supabase/schema.sql. Safe to run again.

create table if not exists public.news_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  news_id text not null,
  semester text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, news_id)
);

alter table public.news_progress enable row level security;

drop policy if exists "read own news" on public.news_progress;
create policy "read own news" on public.news_progress
  for select using (auth.uid() = user_id);
drop policy if exists "write own news" on public.news_progress;
create policy "write own news" on public.news_progress
  for insert with check (auth.uid() = user_id);
drop policy if exists "delete own news" on public.news_progress;
create policy "delete own news" on public.news_progress
  for delete using (auth.uid() = user_id);

grant select, insert, delete on public.news_progress to authenticated;
