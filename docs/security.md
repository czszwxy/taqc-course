# Security of my-university

The threat model and the security log of the site, kept with the owner's security rules (global CLAUDE.md, "SECURITY
REQUIREMENTS"). Update it whenever something here changes, and add a line to the log at the end after every check.

## What the site is

A static website (GitHub Pages, https://courses.kuznyakodu.com.ua/) plus the same app on the owner's PC (`npm run dev`).
There is no server of our own: everything runs in the learner's browser. The only backend is Supabase (accounts,
optional), and the optional gist sync talks to GitHub with the learner's own token.

## What it stores

| Where | What | Who can read it |
|---|---|---|
| The learner's browser (localStorage) | progress, drafts, settings; the Supabase session (`my-university:auth*`); the GitHub token of the gist sync (`my-university:sync`) | that browser only |
| Supabase `auth.users` | the login's stand-in address `<login>@users.my-university.invalid`, a bcrypt password hash, `app_metadata.password_reset_at` while a reset is pending | Supabase only |
| Supabase `public.profiles` | login, first name, last name, optional email (a note, never used to sign in) | the account itself (row level security), the owner |
| Supabase `public.progress` | the progress JSON (≤ 3 MiB), settings, sync counters | the account itself, the owner |
| The learner's secret gist | a copy of their progress | the learner (their own GitHub account) |

No payments, no uploaded files, no messages, no AI calls. Personal data: names and an optional email.

## Users and roles

- **Visitor**: learns without an account; nothing leaves the browser.
- **Learner with an account**: signs in with a login and a password (≥ 10 characters); reads and updates only their
  own profile and progress row. There is no admin role in the app, and sign-up accepts no role fields.
- **Owner**: the Supabase dashboard and SQL Editor (migrations, password resets with `supabase/reset-password.sql`),
  GitHub (repository, Actions variables, Pages) and Cloudflare (DNS, Turnstile). These dashboards are the admin panel:
  they need 2FA.

## What an attacker would want

1. Other learners' data (names, emails, progress), or their accounts (reused passwords, a stolen session).
2. To fill the free Supabase database with spam accounts, so it turns read-only and sync stops for everyone.
3. The learner's GitHub token or Supabase session, through script on the site's origin (XSS) or through task code.
4. Code execution on the owner's PC through the local lab endpoints (`/__lab/run`, `/__lab/python/run`).
5. To trick a learner into clicking inside the site shown in a frame (clickjacking).
6. To get malicious code into the build: the repository, a dependency, a GitHub Action.

## Entry points and their protection

| Entry point | Protection |
|---|---|
| Supabase Auth (sign-up / sign-in / password change) | stand-in addresses only (trigger), password ≥ 10 (server), Supabase rate limits, Turnstile bot check once switched on (`src/features/account/Captcha.tsx`), same answer for a wrong login and a wrong password, no email lookup |
| Supabase tables `profiles`, `progress` | row level security (own row only), explicit grants (select; update of four columns), no insert / delete, CHECK constraints (formats, sizes, JSON objects), a 300 MB budget trigger |
| RPC `account_taken(login)` | the only call open to visitors; tells whether a login exists (needed to pick one), never anything about emails |
| Owner's password reset | a random temporary password that works for one hour and only to set a new one (row level security hides the data until then); every session of the account ends |
| Learner code (TypeScript / Python tasks) | Web Workers with BroadcastChannel, IndexedDB, Cache, Worker removed (`src/runner/isolate-worker.ts`); the worker refuses to run code if one is left |
| Learner web pages (modules 48+) | sandboxed srcdoc frames: no scripts for HTML / CSS tasks; scripts with an opaque origin (no app storage) for scripted tasks; messages checked by `event.source` |
| Imported progress files | zod schema, known shape only, ≤ 3 MiB, app paths only (`src/features/progress/importFile.ts`) |
| Site in a foreign frame | the app does not render when a page of another origin frames it (`src/main.tsx`); `frame-ancestors` once the headers below are served |
| Local lab endpoints | dev server bound to localhost, requests from other origins refused, JSON only, never on the website |
| Repository and build | gitleaks, npm audit, pip-audit and the account tests on every push (`.github/workflows/security.yml`); actions pinned to commit SHAs; Dependabot for actions, npm and pip; `.env` never committed; a ruleset blocks force-push to `main` |

## Security headers

GitHub Pages cannot send headers. `public/_headers` holds the full set (CSP, HSTS, nosniff, X-Frame-Options,
Referrer-Policy, Permissions-Policy), tested against a production build of every task type on 2026-12-10. It takes
effect when the site is served by **Cloudflare Pages** (reads the file as is) or behind the **Cloudflare proxy**
(orange cloud on the `courses` DNS record, SSL mode Full, each header in a Response Header Transform Rule). Until then
`index.html` sets the referrer policy with a `<meta>` tag and `src/main.tsx` guards against framing.

The CSP cannot be strict: learner pages run inline scripts in srcdoc frames, which inherit the policy, the checker
uses `new Function`, and SQL / Python run WebAssembly. Its value is in `connect-src` (data can only go to the site,
Supabase and api.github.com), `object-src 'none'`, `base-uri`, `form-action` and `frame-ancestors`.

## Rules sections that apply

0, 1, 3, 4 (Supabase RLS), 5, 6, 7, 11, 12, 14, 16, 17, 18, 19, 20, 21, 23, 25. Not applicable today: 2 and 24 (no
admin panel in the app; the dashboards are the admin), 8 (no server), 9 (no Telegram), 10 (no LLM calls), 13 and 22
(no payments: they apply as soon as courses are sold, together with the offer, refund and privacy pages), 15 (no
money or stock).

## Accepted for now, or waiting for the owner

- **Session in localStorage** instead of an HttpOnly cookie (rule 14): a static site has no server to set one. The
  compensations are the XSS-free rendering, the worker isolation and the narrow `connect-src`. Fixing it fully needs a
  server function (for example a Cloudflare Worker with cookies).
- **"This login is taken"** at sign-up shows that a login exists (rule 14 asks for the same answer either way). A login
  is a public handle that has to be unique, so the owner decides.
- **First and last name are required** at sign-up although only the profile shows them (rule 19): the owner decides.
- **No privacy policy page** yet, while names and emails are collected (and Cloudflare sees visitors once Turnstile is
  on). A draft can be written; a lawyer reviews it.
- **Public repository** (rule 0 says private): GitHub Pages needs a paid plan for a private repository; Cloudflare Pages
  does not. The tasks' answers are in the site's JavaScript anyway.
- **No backups, no alerts**: the free plan has neither backups nor long log retention (rules 19, 25). Learners keep a
  copy in their browsers; a scheduled `supabase db dump` or the paid plan would close it.

## Owner checklist (dashboards)

- [x] Supabase: minimum password length 10 (was 8), "Confirm email" off, anonymous sign-ins off, JWT expiry 900 s (was 3600), refresh-token reuse detection on. Security Advisor: 0 errors; 3 expected warnings (`account_taken` is callable without sign-in on purpose; leaked-password protection needs a paid plan).
- [x] Migrations `20261203000000_progress_budget.sql` (it had never reached the hosted project) and `20261210000000_reset_expiry_data_shape.sql` applied on 2026-12-10.
- [x] Turnstile widget `my-university` for `courses.kuznyakodu.com.ua` (Managed), `VITE_TURNSTILE_SITE_KEY` in Actions Variables; the check shows on the live sign-in form.
- [x] Turnstile secret key in Supabase → Authentication → Attack Protection (set by the owner on 2026-12-11; a sign-up without a token now gets `captcha_failed`).
- [ ] Sign-up / sign-in rate limit: still the default 30 per 5 minutes per IP (rule 2 asks for 5 failed attempts per 15 minutes; Supabase counts every attempt, so a lower number also slows a class behind one school IP).
- [x] GitHub Pages: "Enforce HTTPS" on, certificate approved (checked 2026-12-10).
- [ ] **2FA on GitHub, Supabase and Cloudflare** — all three were off on 2026-12-10. GitHub matters most: it owns the
  repository (every push deploys the site) and is the only way into Supabase.
- [x] Local development no longer uses the production database: `.env` emptied on 2026-12-10 (README, step 4).
- [ ] Headers: Cloudflare Pages or the Cloudflare proxy (see "Security headers").

## Log

- 2026-12-02: vibe check and ship check. Removed sign-in by email (`login_for_email` told strangers which emails have
  accounts), capped progress size, budget trigger, password ≥ 10, password change, worker isolation, import checks,
  `.env` out of git, gitleaks + npm audit in CI, actions pinned.
- 2026-12-10: checked against the extended rules. Added the temporary-password expiry and forced change, JSON-object
  checks on progress, the Turnstile bot check (off until the owner sets the keys), the framing guard and referrer
  policy, `public/_headers` (tested CSP), pip-audit, the account tests and Dependabot for pip in CI, and this file.
  On the hosted project: it was paused (free plan, 7 days idle) and was resumed; the 20261203 budget migration had
  never been applied and was applied together with 20261210; minimum password length 8 → 10; JWT expiry 3600 → 900 s.
  First CI run with the account tests and pip-audit: all four jobs green.
