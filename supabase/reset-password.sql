-- Owner's password reset for one learner (there is no reset email). Run in the Supabase SQL Editor after replacing
-- LOGIN with the learner's login, and only once you are sure the request comes from that learner (supabase/README.md).
-- Sets a random temporary password, ends every session of the account (a device someone else may be using included)
-- and shows the temporary password once. The learner changes it on the account page right away.
with pw as (
  select encode(extensions.gen_random_bytes(12), 'base64') as temporary_password
),
changed as (
  update auth.users
  set encrypted_password = extensions.crypt((select temporary_password from pw), extensions.gen_salt('bf'))
  where email = lower('LOGIN') || '@users.my-university.invalid'
  returning id
),
signed_out as (
  delete from auth.sessions where user_id in (select id from changed) returning id
)
select
  (select temporary_password from pw) as temporary_password,
  (select count(*) from changed) as accounts_changed,
  (select count(*) from signed_out) as sessions_ended;
