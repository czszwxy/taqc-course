-- Saved progress can never fill the free database.
--
-- Sign-up is open, so the 10 MiB limit per account still let a script make accounts until the 500 MB of the free
-- plan were used up: the project then turns read-only and sync stops for everyone.
-- 1. One account: at most 3 MiB of progress JSON. A whole course of drafts is about 2 MB (the account tests save a
--    2 MB draft). NOT VALID: rows saved before keep loading, only new saves are checked.
-- 2. All accounts: once the progress table (with its indexes and TOAST) passes progress_budget_bytes(), a save may
--    only keep or shrink a row. Sign-in, reading and smaller saves keep working, and the database never reaches the
--    limit through progress. The owner then deletes the spam accounts (Authentication → Users).

alter table public.progress drop constraint progress_data_size;
alter table public.progress add constraint progress_data_size check (octet_length(data::text) <= 3145728) not valid;

-- 300 MB: leaves the rest of the 500 MB for auth, profiles and Postgres itself.
create function public.progress_budget_bytes() returns bigint
language sql stable set search_path = '' as $$ select 314572800::bigint $$;

create function public.progress_within_budget() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_catalog.pg_total_relation_size('public.progress') > public.progress_budget_bytes()
     and pg_catalog.octet_length(new.data::text) > pg_catalog.octet_length(old.data::text) then
    raise exception 'progress storage is full' using errcode = '53100';
  end if;
  return new;
end;
$$;

create trigger progress_within_budget
  before update of data on public.progress
  for each row execute function public.progress_within_budget();

revoke execute on function public.progress_budget_bytes(), public.progress_within_budget() from public, anon, authenticated;
