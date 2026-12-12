-- RxFlow: who may add, edit and delete what the News page shows, and where
-- that content lives.
--
-- Apply after schema.sql and news-progress.sql. Can be run again.
--
-- The allowlist is the whole permission system. The owner is always an admin
-- and is the only account that can change the list; everyone else on it can
-- add, edit and delete news content and nothing else.

begin;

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
  -- Null for standalone topics.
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
  for select to anon, authenticated using (not hidden);

drop policy if exists "admins write news topics" on public.news_topics;
create policy "admins write news topics" on public.news_topics
  for all to authenticated using ((select public.is_site_admin())) with check ((select public.is_site_admin()));

drop policy if exists "read news items" on public.news_items;
create policy "read news items" on public.news_items
  for select to anon, authenticated using (not hidden);

drop policy if exists "admins write news items" on public.news_items;
create policy "admins write news items" on public.news_items
  for all to authenticated using ((select public.is_site_admin())) with check ((select public.is_site_admin()));

drop policy if exists "admins read the admin list" on public.site_admins;
create policy "admins read the admin list" on public.site_admins
  for select to authenticated using ((select public.is_site_owner()));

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

-- Keep the legacy wire format for older clients while moving editor identity
-- into a private audit table. Older clients may still submit updated_by.
create schema if not exists private;
create table if not exists private.news_edits (
  entity text not null,
  entry_id text not null,
  edited_at timestamptz not null,
  editor text not null
);
alter table private.news_edits enable row level security;
revoke all on private.news_edits from public, anon, authenticated;

create or replace function private.record_news_editor() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  editor_email text := auth.jwt() ->> 'email';
begin
  if editor_email is not null then
    insert into private.news_edits values (tg_table_name, new.id, now(), editor_email);
  end if;
  new.updated_by := null;
  return new;
end;
$$;
revoke all on function private.record_news_editor() from public, anon, authenticated;

-- Preserve prior attribution before clearing public fields in this transaction.
lock table public.news_topics, public.news_items in share row exclusive mode;
insert into private.news_edits
  select 'news_topics', id, updated_at, updated_by from public.news_topics where updated_by is not null
  union all
  select 'news_items', id, updated_at, updated_by from public.news_items where updated_by is not null;
update public.news_topics set updated_by = null where updated_by is not null;
update public.news_items set updated_by = null where updated_by is not null;
drop trigger if exists record_news_editor on public.news_topics;
create trigger record_news_editor before insert or update on public.news_topics
  for each row execute function private.record_news_editor();
drop trigger if exists record_news_editor on public.news_items;
create trigger record_news_editor before insert or update on public.news_items
  for each row execute function private.record_news_editor();

-- One idempotent import per semester. The caller's RLS policies still apply.
create table if not exists public.news_imports (
  semester text primary key,
  imported_at timestamptz not null default now()
);
alter table public.news_imports enable row level security;
drop policy if exists "read import state" on public.news_imports;
create policy "read import state" on public.news_imports for select to authenticated using (true);
drop policy if exists "admins import" on public.news_imports;
create policy "admins import" on public.news_imports for insert to authenticated
  with check ((select public.is_site_admin()));
grant select, insert on public.news_imports to authenticated;

create or replace function public.seed_news(p_semester text, p_topics jsonb, p_items jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if not public.is_site_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  insert into public.news_imports (semester) values (p_semester) on conflict do nothing;
  if not found then return; end if;

  insert into public.news_topics
    (id, semester, kind, subject_id, lecture_id, title, note, sheet_url, sheet_label, audio_url, telegram_url, position)
    select id, p_semester, kind, subject_id, nullif(lecture_id, id), title, note, sheet_url,
           sheet_label, audio_url, telegram_url, position
      from jsonb_populate_recordset(null::public.news_topics, p_topics)
    on conflict (id) do nothing;
  insert into public.news_items
    (id, semester, title, body, link_url, link_label, position)
    select id, p_semester, title, body, link_url, link_label, position
      from jsonb_populate_recordset(null::public.news_items, p_items)
    on conflict (id) do nothing;
end;
$$;
revoke all on function public.seed_news(text, jsonb, jsonb) from public, anon;
grant execute on function public.seed_news(text, jsonb, jsonb) to authenticated;

-- Move legacy standalone ticks exactly once. Retain the original timestamps.
with moved as (
  delete from public.lecture_progress p using public.news_topics t
  where p.lecture_id = t.id and p.semester = t.semester
    and (t.lecture_id is null or t.lecture_id = t.id)
  returning p.user_id, p.lecture_id, p.semester, p.completed_at
)
insert into public.news_progress(user_id, news_id, semester, completed_at)
  select user_id, 'topic:' || lecture_id, semester, completed_at from moved
  on conflict do nothing;

notify pgrst, 'reload schema';
commit;
