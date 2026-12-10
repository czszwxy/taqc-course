-- Security fixes from the 2026-12-10 check against the owner's security rules.
--
-- 1. Saved progress and settings must be JSON objects (before, any JSON under the size limit was accepted).
--    NOT VALID: rows saved before keep loading, only new saves are checked.
-- 2. The owner's temporary password (supabase/reset-password.sql) now works like a reset link: once, for one hour.
--    The reset script stamps app_metadata.password_reset_at. While the stamp is there the account can sign in but
--    cannot read or save its profile and progress, so the learner has to choose a new password first; setting it
--    removes the stamp. An hour after the reset, setting a password is refused and the owner has to reset again.
--    A learner cannot remove the stamp by hand: app_metadata is written only by the server.

alter table public.progress
  add constraint progress_data_object check (jsonb_typeof(data) = 'object') not valid,
  add constraint progress_settings_object check (settings is null or jsonb_typeof(settings) = 'object') not valid;

-- One hour, like a password reset link (owner's security rules, section 14).
create function public.temporary_password_lifetime() returns interval
language sql immutable set search_path = '' as $$ select interval '1 hour' $$;

-- True while the signed-in account still has the owner's temporary password.
create function public.reset_pending() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(((select auth.jwt()) -> 'app_metadata') ? 'password_reset_at', false)
$$;

drop policy "Read own profile" on public.profiles;
drop policy "Read own progress" on public.progress;
drop policy "Update own progress" on public.progress;

create policy "Read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id and not (select public.reset_pending()));
create policy "Read own progress" on public.progress
  for select to authenticated using ((select auth.uid()) = user_id and not (select public.reset_pending()));
create policy "Update own progress" on public.progress
  for update to authenticated
  using ((select auth.uid()) = user_id and not (select public.reset_pending()))
  with check ((select auth.uid()) = user_id);

-- The learner's own new password after a reset: removes the stamp, or refuses once the hour has passed.
-- The reset itself sets a new stamp in the same update, so it is left alone.
create function public.handle_password_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reset_at timestamptz := (old.raw_app_meta_data ->> 'password_reset_at')::timestamptz;
begin
  if reset_at is null or new.raw_app_meta_data -> 'password_reset_at' is distinct from old.raw_app_meta_data -> 'password_reset_at' then
    return new;
  end if;
  if reset_at < pg_catalog.now() - public.temporary_password_lifetime() then
    raise exception 'the temporary password has expired';
  end if;
  new.raw_app_meta_data := new.raw_app_meta_data - 'password_reset_at';
  return new;
end;
$$;

create trigger on_auth_user_password_change
  before update of encrypted_password on auth.users
  for each row when (new.encrypted_password is distinct from old.encrypted_password)
  execute function public.handle_password_change();

revoke execute on function public.handle_password_change() from public, anon, authenticated;
