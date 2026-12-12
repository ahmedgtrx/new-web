-- RxFlow: the tables the Google login and the progress ticks need.
-- Run once in the Supabase SQL editor, in this order. Safe to run again.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  semester text check (semester in ('101','102','201','202','301','302','401','402','501','502')),
  migrated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lecture_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  lecture_id text not null,
  semester text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, lecture_id)
);

create table if not exists public.assignment_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  assignment_id text not null,
  semester text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, assignment_id)
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.lecture_progress enable row level security;
alter table public.assignment_progress enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles
  for insert with check (auth.uid() = id and semester is null);
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "read own lectures" on public.lecture_progress;
create policy "read own lectures" on public.lecture_progress
  for select using (auth.uid() = user_id);
drop policy if exists "write own lectures" on public.lecture_progress;
create policy "write own lectures" on public.lecture_progress
  for insert with check (auth.uid() = user_id);
drop policy if exists "update own lectures" on public.lecture_progress;
create policy "update own lectures" on public.lecture_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "delete own lectures" on public.lecture_progress;
create policy "delete own lectures" on public.lecture_progress
  for delete using (auth.uid() = user_id);

drop policy if exists "read own assignments" on public.assignment_progress;
create policy "read own assignments" on public.assignment_progress
  for select using (auth.uid() = user_id);
drop policy if exists "write own assignments" on public.assignment_progress;
create policy "write own assignments" on public.assignment_progress
  for insert with check (auth.uid() = user_id);
drop policy if exists "update own assignments" on public.assignment_progress;
create policy "update own assignments" on public.assignment_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "delete own assignments" on public.assignment_progress;
create policy "delete own assignments" on public.assignment_progress
  for delete using (auth.uid() = user_id);

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.lecture_progress, public.assignment_progress to authenticated;
