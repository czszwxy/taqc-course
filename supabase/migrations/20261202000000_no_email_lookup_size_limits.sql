-- Security fixes from the 2026-12-02 review.
--
-- 1. Nobody can ask the database any more whether an email has an account. login_for_email told any stranger the
--    login behind an email (no sign-in needed, no rate limit), so accounts now sign in with their login only.
--    account_taken checks only the login, and profiles.email is no longer unique: a duplicate email made the sign-up
--    fail, which also told a stranger that the email has an account. The email is now only a note in the profile.
-- 2. A saved progress row has size limits, so one account cannot fill the free database (it then turns read-only and
--    sync stops for everyone). Real progress is far smaller: the account tests save a 2 MB draft.

drop function public.login_for_email(text);

alter table public.profiles drop constraint profiles_email_key;

-- p_email and email_taken stay only so that open tabs of the previous app version keep working; emails are never looked at.
create or replace function public.account_taken(p_login text, p_email text)
returns table (login_taken boolean, email_taken boolean)
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where login = lower(btrim(p_login))), false;
$$;

alter table public.progress
  add constraint progress_data_size check (octet_length(data::text) <= 10485760),
  add constraint progress_settings_size check (settings is null or octet_length(settings::text) <= 65536),
  add constraint progress_epoch_length check (length(epoch) <= 64);
