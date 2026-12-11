-- RxFlow: who may add, edit and delete what the News page shows, and where
-- that content lives.
--
-- Run once in the Supabase SQL editor, after supabase/schema.sql. Safe to run
-- again. Nothing on the site changes until this runs: the page keeps reading
-- content/<semester>/news.js and shows no admin controls.
--
-- The allowlist is the whole permission system. The owner is always an admin
-- and is the only account that can change the list; everyone else on it can
-- add, edit and delete news content and nothing else.

-- 1. The allowlist.
create table if not exists public.site_admins (
  email text primary key check (email = lower(email)),
  added_by text,
  created_at timestamptz not null default now()
);

alter table public.site_admins enable row level security;

-- 2. Who is asking. Security definer so the policies can call these without
--    re-entering site_admins' own policies, which would recurse.
create or replace function public.rx_owner_email()
returns text
language sql
immutable
as $$ select '01030469634ee@gmail.com'::text $$;

create or replace function public.is_site_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and lower(coalesce(auth.jwt() ->> 'email', '')) = public.rx_owner_email();
$$;

create or replace function public.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then false
    when lower(coalesce(auth.jwt() ->> 'email', '')) = public.rx_owner_email() then true
    else exists (
      select 1
        from public.site_admins a
       where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  end;
$$;

revoke all on function public.rx_owner_email() from public;
revoke all on function public.is_site_owner() from public;
revoke all on function public.is_site_admin() from public;
grant execute on function public.rx_owner_email() to anon, authenticated;
grant execute on function public.is_site_owner() to anon, authenticated;
grant execute on function public.is_site_admin() to anon, authenticated;

-- 3. The content. One row per covered topic and one per subject news entry,
--    the same fields content/<semester>/news.js carries.
create table if not exists public.news_topics (
  id text primary key,
  semester text not null,
  kind text not null default 'lecture' check (kind in ('lecture', 'clinical')),
  subject_id text,
  -- The library lecture this topic ticks off. The news page keys its
  -- completion checkbox on it, so it falls back to the topic's own id.
  lecture_id text,
  title text not null,
  note text,
  sheet_url text,
  sheet_label text,
  audio_url text,
  telegram_url text,
  position integer not null default 0,
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.news_items (
  id text primary key,
  semester text not null,
  title text not null,
  body text,
  link_url text,
  link_label text,
  position integer not null default 0,
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text
);

create index if not exists news_topics_semester_idx on public.news_topics (semester, position);
create index if not exists news_items_semester_idx on public.news_items (semester, position);

alter table public.news_topics enable row level security;
alter table public.news_items enable row level security;

-- 4. Rules. Reading the content is open, exactly like the static file it
--    replaces. Writing needs an admin; the list itself needs the owner.
drop policy if exists "read news topics" on public.news_topics;
create policy "read news topics" on public.news_topics
  for select using (true);

drop policy if exists "admins write news topics" on public.news_topics;
create policy "admins write news topics" on public.news_topics
  for all using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "read news items" on public.news_items;
create policy "read news items" on public.news_items
  for select using (true);

drop policy if exists "admins write news items" on public.news_items;
create policy "admins write news items" on public.news_items
  for all using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "admins read the admin list" on public.site_admins;
create policy "admins read the admin list" on public.site_admins
  for select using (public.is_site_admin());

drop policy if exists "owner adds admins" on public.site_admins;
create policy "owner adds admins" on public.site_admins
  for insert with check (public.is_site_owner());

-- The owner's own row can never be deleted, by anyone.
drop policy if exists "owner removes admins" on public.site_admins;
create policy "owner removes admins" on public.site_admins
  for delete using (public.is_site_owner() and email <> public.rx_owner_email());

grant select on public.news_topics to anon, authenticated;
grant insert, update, delete on public.news_topics to authenticated;
grant select on public.news_items to anon, authenticated;
grant insert, update, delete on public.news_items to authenticated;
grant select on public.site_admins to authenticated;
grant insert, delete on public.site_admins to authenticated;

-- 5. The owner is on the list from the start, so the Admins panel has a row to
--    show. is_site_admin() would already treat this account as an admin
--    without it.
insert into public.site_admins (email, added_by)
values (public.rx_owner_email(), 'owner')
on conflict (email) do nothing;

-- Make PostgREST pick up the new tables and functions right away.
notify pgrst, 'reload schema';
