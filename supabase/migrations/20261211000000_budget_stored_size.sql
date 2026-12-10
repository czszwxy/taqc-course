-- The progress budget measures what a save really adds on disk (audit 2026-12-11).
--
-- 20261203000000_progress_budget.sql refused a save over the budget only when its JSON TEXT got longer. A script could
-- fill rows with 3 MiB of "aaaa…" (TOAST compresses that to a few KB) and, once the table was over the budget, swap it
-- for random text of the same length: the same text length passed, yet every row grew by ~3 MiB on disk, and about 70
-- accounts were enough to fill the 500 MB free database.
-- Now a save over the budget must not be bigger than the row's stored value: pg_column_size(new.data) is the value as
-- it will be written before compression (in a BEFORE trigger it is not compressed yet), old.data is the stored,
-- compressed value. This fails closed: over the budget, most saves of a large row are refused until the owner frees
-- space (supabase/README.md). Under the budget nothing changes.

create or replace function public.progress_within_budget() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if pg_catalog.pg_total_relation_size('public.progress') > public.progress_budget_bytes()
     and pg_catalog.pg_column_size(new.data) > pg_catalog.pg_column_size(old.data) then
    raise exception 'progress storage is full' using errcode = '53100';
  end if;
  return new;
end;
$$;

revoke execute on function public.progress_within_budget() from public, anon, authenticated;
