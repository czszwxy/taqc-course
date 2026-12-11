# Accounts on Supabase — setup

The app works without this: without the two values below there is no Sign in button and progress stays in the browser.

## One-time setup of the real project (the owner does this)

1. Sign up at https://supabase.com (GitHub sign-in works) and create a project (free plan, any region close to you).
   Save the database password the wizard shows in your password manager — the app never needs it.
2. **SQL Editor** → New query → paste the whole file `supabase/migrations/20261126000000_accounts.sql` → Run.
   It should say "Success. No rows returned". Then do the same, in order, with every later file in
   `supabase/migrations/` (e.g. `20261202000000_no_email_lookup_size_limits.sql`). Apply a new migration **before**
   pushing the app code that comes with it.
3. **Authentication → Sign In / Providers → Email**:
   - **Confirm email: OFF** — accounts sign in with a made-up address `<login>@users.my-university.invalid`, which can
     never receive mail; with confirmation on, every sign-up fails.
   - Minimum password length: **10**.
   - **Authentication → Sessions / JWT**: access token (JWT) expiry **900** seconds (15 minutes; the default is an
     hour). A token keeps working until it expires, even after sign-out, so shorter is safer; the app refreshes it
     by itself.
4. **Project Settings → API**: copy the **Project URL** and the **Publishable** key for step 5. Do **not** put them
   into `.env` for `npm run dev`: development must not touch the real learners' data (owner's security rules,
   section 21). Keep `.env` (a copy of `.env.example`, never committed) empty, so `npm run dev` has no accounts, or
   point it at the local copy: `npm run db:start`, then `npx supabase status` shows its URL and publishable key.
   Never paste the **secret** key anywhere in the project.
5. For the website: GitHub → the repository → **Settings → Secrets and variables → Actions → Variables** → add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` with the same values (Variables, not Secrets: both are
   public). The website build reads them, so accounts appear on https://courses.kuznyakodu.com.ua/ after the next push.
6. **Bot check (Cloudflare Turnstile, free)** on sign-up, sign-in and password change. Order matters: the website
   must show the check before Supabase starts asking for it, or every sign-in fails.
   1. Cloudflare dashboard → **Turnstile** → Add widget: name `my-university`, hostname `courses.kuznyakodu.com.ua`,
      mode **Managed**. It gives a **site key** (public) and a **secret key** (keep it secret).
   2. GitHub → Actions **Variables** → add `VITE_TURNSTILE_SITE_KEY` = the site key. Push (or re-run "Deploy
      website") and check that the account page shows the check.
   3. Supabase → **Authentication → Bot and Abuse Protection** → enable CAPTCHA protection, provider **Turnstile**,
      paste the **secret key**, save.
   To switch it off again, do the same backwards: Supabase first, then the variable.
   If every sign-up / sign-in shows "The check that stops bots did not pass" although the widget shows a tick, the
   reason is in the response of `POST <project>.supabase.co/auth/v1/token` (DevTools → Network → Response):
   `"msg": "captcha protection: request disallowed (invalid-input-secret)"` means the secret saved in Supabase is not
   the secret of this widget (the site key pasted instead of the secret, a stray space, or the secret was rotated in
   Cloudflare). Copy the **Secret key** again (Turnstile → the widget → Settings), paste it into Supabase, save.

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
  temporary password once. It works for **one hour** and only to choose a new password: when they sign in with it,
  the account page asks for their own password before anything else, and until then the account cannot read or save
  its progress. After the hour, run the script again.
  Learners who still know their password change it there themselves; that also signs out their other devices.
- Forgot login: learners sign in with their login only (there is no sign-in by email: it would tell strangers
  which emails have an account). If they gave an email, find it in **SQL Editor**:
  `select login from public.profiles where email = lower('THEIR-EMAIL');` (an email may belong to several accounts).
- A learner's saved progress is limited to 3 MB of JSON (`progress_data_size`), and once the whole progress table
  passes 300 MB (`progress_budget_bytes()`) saves may only shrink, so sign-ups cannot fill the free database. A save
  over either limit shows a sync error in the app. Over the budget a save may not make a row bigger than what is
  stored now, so most saves fail until there is space again (migration `20261211000000_budget_stored_size.sql`). If
  the budget fills up, look for spam accounts under **Authentication → Users** and delete them, then run
  `vacuum full public.progress;` in **SQL Editor**: the table size the budget reads only shrinks after that (it locks
  the table for a moment). If real learners fill it, the project has outgrown the free plan: raise
  `progress_budget_bytes()` after upgrading.
- Free plan backups are not automatic: Settings → Export / Import in the app still works per learner. Before running
  a migration on the real project, download a backup (**Database → Backups** on a paid plan, or `npx supabase db dump
  --db-url <connection string> -f backup.sql` with the database password from your password manager).

## Local copy for tests (needs Docker Desktop)

```
npm run db:start      # local Supabase on http://127.0.0.1:54321 (first start downloads images)
npm run test:accounts # end-to-end account tests in Chromium against it
npm run db:stop
```

A new migration reaches a running local copy with `npx supabase migration up` (no reset needed).

### Testing the bot check

`e2e/captcha.spec.ts` runs only when asked for, with Cloudflare's test keys (the check always passes):

1. In `supabase/config.jsonc` (auth section) temporarily replace the commented `"captcha"` block with
   `"captcha": { "enabled": true, "provider": "turnstile", "secret": "1x0000000000000000000000000000000AA" },`
   and run `npx supabase stop` + `npx supabase start`.
2. `E2E_TURNSTILE_SITE_KEY=1x00000000000000000000AA npx playwright test -c e2e captcha.spec.ts`
3. Put the block back and restart again: with captcha on, the API tests of `accounts.spec.ts` cannot sign up.
