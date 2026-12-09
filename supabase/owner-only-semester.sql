-- The semester switcher in the header is owner-only in the client, which is
-- cosmetic. This is the real lock: profiles.semester can only be written by
-- the app's own semester action, set_my_semester(), which always writes the
-- caller's own row. A direct REST update of the column is refused, and the
-- other profile fields (name, photo, updated_at) stay writable as before.
--
-- Repeatable: safe to run again on the same project.

-- The one sanctioned writer. Security definer so it can raise the flag the
-- guard below looks for; it only ever touches the caller's own row.
create or replace function public.set_my_semester(p_semester text)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_semester is null
     or p_semester not in ('101','102','201','202','301','302','401','402','501','502') then
    raise exception 'Unsupported semester: %', p_semester using errcode = '22023';
  end if;
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  -- Transaction-local, and only reachable from inside this function.
  perform set_config('rxflow.semester_write', 'on', true);
  update public.profiles
     set semester = p_semester,
         updated_at = now()
   where id = auth.uid();
  -- Clear the flag straight away: it must never leak past this statement.
  perform set_config('rxflow.semester_write', '', true);
  if not found then
    raise exception 'No profile row for this account.' using errcode = 'P0002';
  end if;
  return p_semester;
end;
$$;

revoke all on function public.set_my_semester(text) from public;
revoke all on function public.set_my_semester(text) from anon;
grant execute on function public.set_my_semester(text) to authenticated;

-- The guard: refuse any semester change that did not come through the action
-- above. Other columns are untouched, so ordinary profile saves still work.
create or replace function public.guard_profile_semester()
returns trigger
language plpgsql
as $$
begin
  if new.semester is distinct from old.semester
     and coalesce(current_setting('rxflow.semester_write', true), '') <> 'on' then
    raise exception 'The semester can only be changed from the profile page.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_semester on public.profiles;
create trigger guard_profile_semester
  before update on public.profiles
  for each row
  execute function public.guard_profile_semester();

-- Make PostgREST pick up the new function right away.
notify pgrst, 'reload schema';
