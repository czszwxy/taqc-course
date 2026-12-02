# Accounts on Supabase — setup

The app works without this: without the two values below there is no Sign in button and progress stays in the browser.

## One-time setup of the real project (the owner does this)

1. Sign up at https://supabase.com (GitHub sign-in works) and create a project (free plan, any region close to you).
   Save the database password the wizard shows in your password manager — the app never needs it.
2. **SQL Editor** → New query → paste the whole file `supabase/migrations/20261126000000_accounts.sql` → Run.
   It should say "Success. No rows returned". Then do the same, in order, with every later file in
   `supabase/migrations/` (e.g. `20261202000000_no_email_lookup_size_limits.sql`).
3. **Authentication → Sign In / Providers → Email**:
   - **Confirm email: OFF** — accounts sign in with a made-up address `<login>@users.my-university.invalid`, which can
     never receive mail; with confirmation on, every sign-up fails.
   - Minimum password length: **10**.
4. **Project Settings → API**: copy the **Project URL** and the **Publishable** key. For `npm run dev`, copy
   `.env.example` to `.env` (it is never committed) and fill them in:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   Never paste the **secret** key anywhere in the project.
5. For the website: GitHub → the repository → **Settings → Secrets and variables → Actions → Variables** → add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` with the same values (Variables, not Secrets: both are
   public). The website build reads them, so accounts appear on https://courses.kuznyakodu.com.ua/ after the next push.

## Good to know

- Free projects **pause after 7 days without any use**. Then nobody can sign in on a new device (learning still works
  and syncs later): open the dashboard and press **Restore project**.
- Users are listed under **Authentication → Users**; deleting one also deletes their profile and progress.
  Do not add users from the dashboard — the sign-up trigger refuses accounts created without the app.
- Forgot password: there is no reset email (no mail service), so you reset it by hand. Anyone can write to you
  claiming a login, so first make sure the request really comes from that learner: it comes from the email in their
  profile (`select email from public.profiles where login = 'LOGIN';`), or they can tell you something only they know
  (which lessons they finished, roughly when they signed up). A login-only account with no such proof: decline — they
  can create a new account. Then paste [reset-password.sql](reset-password.sql) into **SQL Editor**, put their login in
  place of `LOGIN` and run it: it sets a random temporary password, signs the account out everywhere and shows the
  temporary password once. Send it to them and ask them to change it at once (account page → **Change password**).
  Learners who still know their password change it there themselves; that also signs out their other devices.
- Forgot login: learners sign in with their login only (there is no sign-in by email: it would tell strangers
  which emails have an account). If they gave an email, find it in **SQL Editor**:
  `select login from public.profiles where email = lower('THEIR-EMAIL');` (an email may belong to several accounts).
- A learner's saved progress is limited to 3 MB of JSON (`progress_data_size`), and once the whole progress table
  passes 300 MB (`progress_budget_bytes()`) saves may only shrink, so sign-ups cannot fill the free database. A save
  over either limit shows a sync error in the app. If the budget fills up, look for spam accounts under
  **Authentication → Users** and delete them.
- Free plan backups are not automatic: Settings → Export / Import in the app still works per learner.

## Local copy for tests (needs Docker Desktop)

```
npm run db:start      # local Supabase on http://127.0.0.1:54321 (first start downloads images)
npm run test:accounts # end-to-end account tests in Chromium against it
npm run db:stop
```
