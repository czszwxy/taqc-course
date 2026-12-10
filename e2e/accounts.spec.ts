import { expect, test, type Browser, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';
import fs from 'node:fs';

/**
 * User accounts end to end, against the LOCAL Supabase (see playwright.config.ts). Every test makes its own accounts
 * with unique logins, so tests never depend on each other or on what an earlier run left behind.
 */

const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? '';
const PUBLISHABLE_KEY = process.env.E2E_PUBLISHABLE_KEY ?? '';
const SECRET_KEY = process.env.E2E_SECRET_KEY ?? '';
const PASSWORD = 'secret-pass-123';
const LESSON_A = { path: '/learn/01-intro-to-testing/01-what-is-testing', id: '01-intro-to-testing/01-what-is-testing' };
const LESSON_B = { path: '/learn/01-intro-to-testing/02-qa-qc-testing', id: '01-intro-to-testing/02-qa-qc-testing' };
const SYNC_TIMEOUT_MS = 20_000;
const PHONE_WIDTH = 375;
const PHONE_HEIGHT = 812;
const PHONE = { width: PHONE_WIDTH, height: PHONE_HEIGHT };
/**
 * The message after the account vanished: "This account no longer exists…" or "Your session has ended…";
 * rejects "No connection…". https://regex101.com/?regex=no+longer+exists%7Csession+has+ended&testString=This+account+no+longer+exists
 */
const ACCOUNT_GONE = /no longer exists|session has ended/;
const BIG_DRAFT_CHARS = 2_000_000;
/** Just over the database's limit on saved progress (progress_data_size: 3 MiB of JSON text). */
const OVER_LIMIT_CHARS = 3_200_000;
/** Length of the padding in the budget swap test: far over Postgres' 2 kB compression threshold, far under 3 MiB. */
const PAD_CHARS = 100_000;
/** md5() gives 32 hex characters: PAD_CHARS / 32 of them make random text of the same length as the padding. */
const MD5_HEX_CHARS = 32;
/** The local database container (`supabase_db_<project_id>` of supabase/config.jsonc). */
const DB_CONTAINER = 'supabase_db_my-university';
/**
 * psql's error when the budget trigger refuses a save. Matches 'ERROR:  progress storage is full'; rejects 'UPDATE 1'.
 * https://regex101.com/?regex=progress+storage+is+full&testString=ERROR%3A++progress+storage+is+full
 */
const BUDGET_FULL = /progress storage is full/;
/** The owner's reset script (README), run here exactly as in the SQL Editor. */
const RESET_SQL = new URL('../supabase/reset-password.sql', import.meta.url);
/** Runs SQL as the database owner in the local container; `-t -A` prints bare `a|b|c` rows. */
const runSql = (sql: string, flags = ''): string =>
  execSync(`docker exec -i ${DB_CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 ${flags}`, { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
/** Runs the owner's reset script for `login`: [temporary password, accounts changed, sessions ended]. */
const resetPassword = (login: string): string[] =>
  runSql(fs.readFileSync(RESET_SQL, 'utf8').replace("lower('LOGIN')", `lower('${login}')`), '-t -A').trim().split('|');
const NEW_PASSWORD = 'my-own-pass-789';
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_SERVER_ERROR = 500;
/** Over the limits of progress_epoch_length (64 characters) and progress_settings_size (64 KiB). */
const LONG_EPOCH = 65;
const BIG_SETTINGS_CHARS = 70_000;
/** Postgres error code of a failed CHECK constraint. */
const CHECK_VIOLATION = '23514';
const RADIX = 36;
const runId = Date.now().toString(RADIX);
const counter = { next: 0 };
const uniqueLogin = (): string => `e2e${runId}${(counter.next += 1)}`;
const standIn = (login: string): string => `${login}@users.my-university.invalid`;

interface SignUpOptions {
  login: string;
  email?: string;
  addDevice?: boolean;
}

async function signUp(page: Page, { login, email, addDevice }: SignUpOptions): Promise<void> {
  await page.goto('/account?mode=signup');
  if (!email) await page.getByText('Login only', { exact: true }).click();
  await page.getByLabel('First name').fill('Test');
  await page.getByLabel('Last name').fill('Learner');
  await page.getByLabel('Login', { exact: true }).fill(login);
  if (email) await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Repeat password').fill(PASSWORD);
  const box = page.getByLabel("Add this browser's progress to my account");
  if (addDevice !== undefined && (await box.count()) > 0) await box.setChecked(addDevice);
  await page.getByRole('button', { name: 'Create account' }).click();
}

async function signIn(page: Page, identifier: string, password = PASSWORD, addDevice = false): Promise<void> {
  await page.goto('/account');
  await page.getByLabel('Login', { exact: true }).fill(identifier);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const box = page.getByLabel("Add this browser's progress to my account");
  if ((await box.count()) > 0) await box.setChecked(addDevice);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

const signedIn = (page: Page): Promise<void> => expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();

/** Waits until this browser has no unsaved changes (the account store's counters match). */
async function synced(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const saved = JSON.parse(localStorage.getItem('my-university:account') ?? '{}') as { state?: { user?: unknown; changes?: number; syncedChanges?: number } };
          return saved.state?.user ? saved.state.changes === saved.state.syncedChanges : null;
        }),
      { timeout: SYNC_TIMEOUT_MS },
    )
    .toBe(true);
}

async function markRead(page: Page, lesson: { path: string }): Promise<void> {
  await page.goto(lesson.path);
  await page.getByRole('button', { name: 'Mark as read & go to practice' }).click();
}

function theoryRead(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('my-university:progress') ?? '{}') as { state?: { theoryRead?: Record<string, string> } };
    return Object.keys(saved.state?.theoryRead ?? {}).sort();
  });
}

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

const lastSyncedAt = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('my-university:account') ?? '{}') as { state?: { lastSyncedAt?: string } };
    return saved.state?.lastSyncedAt ?? null;
  });

/** Clicks "Sync now" and waits until that sync has finished (the counters may already match before it starts). */
async function syncNow(page: Page): Promise<void> {
  const before = await lastSyncedAt(page);
  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect.poll(() => lastSyncedAt(page), { timeout: SYNC_TIMEOUT_MS }).not.toBe(before);
}

test('sign up with email, then sign in with the login in a new browser sees the same progress', async ({ page, browser }) => {
  const login = uniqueLogin();
  const email = `${login}@example.com`;
  await signUp(page, { login, email });
  await signedIn(page);
  await markRead(page, LESSON_A);
  await page.goto('/account');
  await synced(page);

  const phone = await newPage(browser);
  // The email is not a way in (no lookup that would reveal accounts): the form asks for the login before any request.
  await signIn(phone, email);
  await expect(phone.getByText('Sign in with your login (the one you chose when you signed up), not your email.', { exact: false })).toBeVisible();
  await signIn(phone, login);
  await signedIn(phone);
  await synced(phone);
  expect(await theoryRead(phone)).toContain(LESSON_A.id);
  await expect(phone.locator('#main').getByText(login, { exact: true })).toBeVisible();
});

test('the interface language chosen with Alt+M follows the account to another browser', async ({ page, browser }) => {
  const login = uniqueLogin();
  await signUp(page, { login });
  await signedIn(page);
  await page.keyboard.press('Alt+KeyM');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.getByRole('heading', { name: 'Твій акаунт' })).toBeVisible();
  await synced(page);

  const laptop = await newPage(browser);
  await signIn(laptop, login);
  await expect(laptop.locator('html')).toHaveAttribute('lang', 'uk', { timeout: SYNC_TIMEOUT_MS });
  await expect(laptop.getByRole('heading', { name: 'Твій акаунт' })).toBeVisible();
});

test('sign up with a login only, then sign in with the login typed in capitals and spaces', async ({ page, browser }) => {
  const login = uniqueLogin();
  await signUp(page, { login });
  await signedIn(page);
  await expect(page.getByText('none (signed up with a login only)')).toBeVisible();

  const other = await newPage(browser);
  await signIn(other, `  ${login.toUpperCase()} `);
  await signedIn(other);
});

test('a taken login and wrong credentials show their messages; an email already in use reveals nothing', async ({ page, browser }) => {
  const login = uniqueLogin();
  const email = `${login}@example.com`;
  await signUp(page, { login, email });
  await signedIn(page);

  const other = await newPage(browser);
  await signUp(other, { login, email: `other.${email}` });
  await expect(other.getByText('This login is taken. Try another one.')).toBeVisible();
  // The same email on a second account just works: a refusal would tell a stranger that the email has an account.
  await signUp(other, { login: uniqueLogin(), email: email.toUpperCase() });
  await signedIn(other);
  const third = await newPage(browser);
  await signIn(third, login, 'wrong-password-1');
  await expect(third.getByText('Wrong login or password.')).toBeVisible();
  await signIn(third, `nobody.${login}`);
  await expect(third.getByText('Wrong login or password.')).toBeVisible();
});

test("the browser's progress moves into a new account, and signing out brings the browser's own progress back", async ({ page, browser }) => {
  await markRead(page, LESSON_A);
  const login = uniqueLogin();
  await signUp(page, { login, addDevice: true });
  await signedIn(page);
  await synced(page);
  await markRead(page, LESSON_B);
  await page.goto('/account');
  await synced(page);
  expect(await theoryRead(page)).toEqual([LESSON_A.id, LESSON_B.id].sort());

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  expect(await theoryRead(page)).toEqual([LESSON_A.id]);

  const other = await newPage(browser);
  await signIn(other, login);
  await synced(other);
  expect(await theoryRead(other)).toEqual([LESSON_A.id, LESSON_B.id].sort());
});

test('signing in on a friend’s browser does not take their progress', async ({ page, browser }) => {
  const login = uniqueLogin();
  await signUp(page, { login });
  await signedIn(page);
  const friend = await newPage(browser);
  await markRead(friend, LESSON_B);
  await signIn(friend, login);
  await synced(friend);
  expect(await theoryRead(friend)).toEqual([]);
});

test('two browsers saving different lessons at the same moment keep both', async ({ page, browser }) => {
  const login = uniqueLogin();
  await signUp(page, { login });
  await signedIn(page);
  const other = await newPage(browser);
  await signIn(other, login);
  await synced(other);

  await markRead(page, LESSON_A);
  await markRead(other, LESSON_B);
  await Promise.all([page.goto('/account'), other.goto('/account')]);
  await synced(page);
  await synced(other);
  await syncNow(page);
  await synced(page);
  await syncNow(other);
  await synced(other);
  const both = [LESSON_A.id, LESSON_B.id].sort();
  expect(await theoryRead(page)).toEqual(both);
  expect(await theoryRead(other)).toEqual(both);
});

test('a deleted account keeps the progress in the browser and asks to sign in again', async ({ page }) => {
  const login = uniqueLogin();
  await signUp(page, { login });
  await signedIn(page);
  await markRead(page, LESSON_A);
  await page.goto('/account');
  await synced(page);

  const admin = createClient(SUPABASE_URL, SECRET_KEY, { auth: { persistSession: false } });
  const { data } = await admin.auth.admin.listUsers();
  const user = data.users.find((u) => u.email === standIn(login));
  expect(user, 'the test account exists').toBeTruthy();
  await admin.auth.admin.deleteUser(user?.id ?? '');

  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect(page.getByRole('alert')).toContainText(ACCOUNT_GONE);
  expect(await theoryRead(page)).toContain(LESSON_A.id);
});

test('signing out while offline warns before unsaved work leaves the browser', async ({ page }) => {
  const login = uniqueLogin();
  await signUp(page, { login });
  await signedIn(page);
  await synced(page);
  await markRead(page, LESSON_A);
  await page.route(`${SUPABASE_URL}/**`, (route) => route.abort());
  await page.getByRole('link', { name: `Your account: ${login}` }).click();

  const dialog = page.waitForEvent('dialog');
  await page.getByRole('button', { name: 'Sign out' }).click();
  const warning = await dialog;
  expect(warning.message()).toContain('not saved to your account');
  await warning.dismiss();
  await signedIn(page);
  expect(await theoryRead(page)).toContain(LESSON_A.id);
});

test('with Supabase unreachable the app still opens and works, and says there is no connection', async ({ page }) => {
  await page.route(`${SUPABASE_URL}/**`, (route) => route.abort());
  await markRead(page, LESSON_A);
  expect(await theoryRead(page)).toEqual([LESSON_A.id]);
  await signIn(page, uniqueLogin());
  await expect(page.getByRole('alert')).toContainText('No connection. Check the internet and try again.');
});

test("one account cannot read or change another account's progress", async () => {
  const client = () => createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const [anna, taras] = [client(), client()];
  const [annaLogin, tarasLogin] = [uniqueLogin(), uniqueLogin()];
  const meta = (login: string) => ({ data: { login, first_name: 'T', last_name: 'L', email: '' } });
  const a = await anna.auth.signUp({ email: standIn(annaLogin), password: PASSWORD, options: meta(annaLogin) });
  const t = await taras.auth.signUp({ email: standIn(tarasLogin), password: PASSWORD, options: meta(tarasLogin) });
  const annaId = a.data.user?.id ?? '';
  expect(t.error).toBeNull();

  const rows = await taras.from('progress').select('user_id');
  expect(rows.data?.map((r) => r.user_id)).toEqual([t.data.user?.id]);
  const profiles = await taras.from('profiles').select('login');
  expect(profiles.data?.map((p) => p.login)).toEqual([tarasLogin]);
  const changed = await taras.from('progress').update({ data: {} }).eq('user_id', annaId).select('user_id');
  expect(changed.data).toEqual([]);
  const stranger = await client().from('progress').select('user_id');
  expect(stranger.data ?? []).toEqual([]);
});

test('without signing in, the API gives nothing and changes nothing', async () => {
  const stranger = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const reads = [await stranger.from('progress').select('user_id'), await stranger.from('profiles').select('login')];
  expect(reads.map((r) => r.status)).toEqual([HTTP_UNAUTHORIZED, HTTP_UNAUTHORIZED]);
  const write = await stranger.from('progress').update({ data: {} }).neq('rev', -1).select('user_id');
  expect(write.status).toBe(HTTP_UNAUTHORIZED);
  const trigger = await stranger.rpc('handle_new_user');
  expect(trigger.error).not.toBeNull();
});

test('a signed-in learner cannot change protected columns, add or delete rows, or edit the profile', async () => {
  const learner = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const other = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const [login, otherLogin] = [uniqueLogin(), uniqueLogin()];
  const meta = (l: string) => ({ data: { login: l, first_name: 'T', last_name: 'L', email: '' } });
  const me = await learner.auth.signUp({ email: standIn(login), password: PASSWORD, options: meta(login) });
  const them = await other.auth.signUp({ email: standIn(otherLogin), password: PASSWORD, options: meta(otherLogin) });
  const [myId, theirId] = [me.data.user?.id ?? '', them.data.user?.id ?? ''];

  const results = {
    moveRow: (await learner.from('progress').update({ user_id: theirId }).eq('user_id', myId)).status,
    addRow: (await learner.from('progress').insert({ user_id: theirId, data: {} })).status,
    deleteRow: (await learner.from('progress').delete().eq('user_id', myId)).status,
    renameLogin: (await learner.from('profiles').update({ login: 'admin' }).eq('id', myId)).status,
    addProfile: (await learner.from('profiles').insert({ id: theirId, login: 'x-' + login, first_name: 'X', last_name: 'X' })).status,
  };
  expect(results).toEqual({ moveRow: HTTP_FORBIDDEN, addRow: HTTP_FORBIDDEN, deleteRow: HTTP_FORBIDDEN, renameLogin: HTTP_FORBIDDEN, addProfile: HTTP_FORBIDDEN });
  const stillMine = await learner.from('progress').select('user_id');
  expect(stillMine.data?.map((r) => r.user_id)).toEqual([myId]);
});

test('bad values in a save are refused with a 4xx, never a 500', async () => {
  const learner = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const login = uniqueLogin();
  const created = await learner.auth.signUp({ email: standIn(login), password: PASSWORD, options: { data: { login, first_name: 'T', last_name: 'L', email: '' } } });
  const userId = created.data.user?.id ?? '';
  const save = async (values: Record<string, unknown>): Promise<number> => (await learner.from('progress').update(values).eq('user_id', userId)).status;

  const statuses = [
    await save({ epoch: 'e'.repeat(LONG_EPOCH) }),
    await save({ settings: { theme: 'x'.repeat(BIG_SETTINGS_CHARS) } }),
    await save({ rev: 'not a number' }),
    await save({ data: null }),
    await save({ data: ['not', 'an', 'object'] }),
    await save({ settings: 'not an object' }),
  ];
  expect(statuses.every((s) => s >= HTTP_BAD_REQUEST && s < HTTP_SERVER_ERROR)).toBe(true);
});

test('a stranger cannot find out which emails have an account', async () => {
  const stranger = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const login = uniqueLogin();
  const email = `${login}@example.com`;
  const owner = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const created = await owner.auth.signUp({ email: standIn(login), password: PASSWORD, options: { data: { login, first_name: 'T', last_name: 'L', email } } });
  expect(created.error).toBeNull();

  const lookup = await stranger.rpc('login_for_email', { p_email: email });
  expect(lookup.data).toBeNull();
  expect(lookup.error).not.toBeNull();
  const taken = await stranger.rpc('account_taken', { p_login: uniqueLogin(), p_email: email }).single<{ email_taken: boolean }>();
  expect(taken.data?.email_taken).toBe(false);
});

test('one account cannot store more progress than the size limit', async () => {
  const learner = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const login = uniqueLogin();
  const created = await learner.auth.signUp({ email: standIn(login), password: PASSWORD, options: { data: { login, first_name: 'T', last_name: 'L', email: '' } } });
  const userId = created.data.user?.id ?? '';
  expect(created.error).toBeNull();

  const fits = await learner.from('progress').update({ data: { drafts: { big: 'x'.repeat(BIG_DRAFT_CHARS) } } }).eq('user_id', userId).select('user_id');
  expect(fits.error).toBeNull();
  const tooBig = await learner.from('progress').update({ data: { drafts: { big: 'x'.repeat(OVER_LIMIT_CHARS) } } }).eq('user_id', userId).select('user_id');
  expect(tooBig.error?.code).toBe(CHECK_VIOLATION);
});

test('once the progress table is over its budget, saves may shrink but not grow', async () => {
  const learner = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const login = uniqueLogin();
  const created = await learner.auth.signUp({ email: standIn(login), password: PASSWORD, options: { data: { login, first_name: 'T', last_name: 'L', email: '' } } });
  const userId = created.data.user?.id ?? '';
  expect(created.error).toBeNull();
  // The real trigger with a budget of 0 bytes, inside a transaction that is rolled back.
  const psql = (body: string): string =>
    runSql(`begin;\ncreate or replace function public.progress_budget_bytes() returns bigint language sql stable set search_path = '' as $$ select 0::bigint $$;\n${body}\nrollback;\n`);
  expect(psql(`update public.progress set data = '{}'::jsonb where user_id = '${userId}';`)).toContain('UPDATE 1');
  expect(() => psql(`update public.progress set data = '{"tasks":{"a":1}}'::jsonb where user_id = '${userId}';`)).toThrow(BUDGET_FULL);
});

test('over the budget, swapping compressible progress for random text of the same length is refused', async () => {
  const learner = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const login = uniqueLogin();
  const created = await learner.auth.signUp({ email: standIn(login), password: PASSWORD, options: { data: { login, first_name: 'T', last_name: 'L', email: '' } } });
  const userId = created.data.user?.id ?? '';
  expect(created.error).toBeNull();
  // Stored compressed: a few hundred bytes on disk for 100 000 characters of JSON text.
  runSql(`update public.progress set data = jsonb_build_object('tasks', '{}'::jsonb, 'pad', repeat('a', ${PAD_CHARS})) where user_id = '${userId}';\n`);
  // The same text length, but random: about 100 kB on disk. Over the budget (0 bytes here, rolled back) it must not pass.
  const swap = `update public.progress set data = jsonb_build_object('tasks', '{}'::jsonb, 'pad', (select string_agg(md5(random()::text), '') from generate_series(1, ${PAD_CHARS / MD5_HEX_CHARS}))) where user_id = '${userId}';`;
  expect(() =>
    runSql(`begin;\ncreate or replace function public.progress_budget_bytes() returns bigint language sql stable set search_path = '' as $$ select 0::bigint $$;\n${swap}\nrollback;\n`),
  ).toThrow(BUDGET_FULL);
});

test('a real address cannot be registered as a login', async () => {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const login = uniqueLogin();
  const result = await client.auth.signUp({ email: `${login}@example.com`, password: PASSWORD, options: { data: { login, first_name: 'M', last_name: 'M' } } });
  expect(result.error).not.toBeNull();
});

test('the server refuses a password shorter than 10 characters, even without the app', async () => {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const login = uniqueLogin();
  const result = await client.auth.signUp({ email: standIn(login), password: 'secret-12', options: { data: { login, first_name: 'T', last_name: 'L', email: '' } } });
  expect(result.error?.code).toBe('weak_password');
});

test('changing the password needs the current one and signs out other devices', async ({ page }) => {
  const login = uniqueLogin();
  const newPassword = 'another-pass-456';
  await signUp(page, { login });
  await signedIn(page);
  const otherDevice = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  expect((await otherDevice.auth.signInWithPassword({ email: standIn(login), password: PASSWORD })).error).toBeNull();

  await page.getByRole('button', { name: 'Change password' }).click();
  await page.getByLabel('Current password').fill('not-my-password');
  await page.getByLabel('New password').fill(newPassword);
  await page.getByLabel('Repeat password').fill(newPassword);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Wrong password.')).toBeVisible();

  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('status')).toContainText('Password changed');

  expect((await otherDevice.auth.refreshSession()).error).not.toBeNull();
  const fresh = () => createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  expect((await fresh().auth.signInWithPassword({ email: standIn(login), password: PASSWORD })).error).not.toBeNull();
  expect((await fresh().auth.signInWithPassword({ email: standIn(login), password: newPassword })).error).toBeNull();
  await syncNow(page);
});

test("the owner's reset script sets a temporary password and signs the account out everywhere", async () => {
  const login = uniqueLogin();
  const device = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const created = await device.auth.signUp({ email: standIn(login), password: PASSWORD, options: { data: { login, first_name: 'T', last_name: 'L', email: '' } } });
  expect(created.error).toBeNull();

  const [temporary, changed, ended] = resetPassword(login);
  expect([changed, Number(ended) > 0]).toEqual(['1', true]);
  expect((await device.auth.refreshSession()).error).not.toBeNull();
  const fresh = () => createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  expect((await fresh().auth.signInWithPassword({ email: standIn(login), password: PASSWORD })).error).not.toBeNull();

  // The temporary password opens nothing but the way to a new password.
  const learner = fresh();
  expect((await learner.auth.signInWithPassword({ email: standIn(login), password: temporary })).error).toBeNull();
  expect((await learner.from('profiles').select('login')).data).toEqual([]);
  expect((await learner.from('progress').select('user_id')).data).toEqual([]);
  expect((await learner.auth.updateUser({ password: NEW_PASSWORD })).error).toBeNull();
  expect((await learner.auth.refreshSession()).error).toBeNull();
  expect((await learner.from('profiles').select('login')).data).toEqual([{ login }]);
  expect((await fresh().auth.signInWithPassword({ email: standIn(login), password: temporary })).error).not.toBeNull();
});

test('an hour after the reset the temporary password can no longer set a new one', async () => {
  const login = uniqueLogin();
  const created = await createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } }).auth.signUp({
    email: standIn(login),
    password: PASSWORD,
    options: { data: { login, first_name: 'T', last_name: 'L', email: '' } },
  });
  expect(created.error).toBeNull();
  const [temporary] = resetPassword(login);
  runSql(
    `update auth.users set raw_app_meta_data = jsonb_set(raw_app_meta_data, '{password_reset_at}', to_jsonb(now() - interval '2 hours')) where email = '${standIn(login)}';`,
  );

  const learner = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  expect((await learner.auth.signInWithPassword({ email: standIn(login), password: temporary })).error).toBeNull();
  expect((await learner.auth.updateUser({ password: NEW_PASSWORD })).error).not.toBeNull();
  const again = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  expect((await again.auth.signInWithPassword({ email: standIn(login), password: NEW_PASSWORD })).error).not.toBeNull();
});

test('signing in with the temporary password asks for a new one, then opens the account', async ({ page, browser }) => {
  const login = uniqueLogin();
  await signUp(page, { login });
  await signedIn(page);
  await markRead(page, LESSON_A);
  await page.goto('/account');
  await synced(page);
  const [temporary] = resetPassword(login);

  const other = await newPage(browser);
  await signIn(other, login, temporary);
  await expect(other.getByRole('heading', { name: 'Choose your own password' })).toBeVisible();
  await other.getByLabel('New password').fill(temporary);
  await other.getByLabel('Repeat password').fill(temporary);
  await other.getByRole('button', { name: 'Save and continue' }).click();
  await expect(other.getByText('Pick a new password, not the current one.')).toBeVisible();
  await other.getByLabel('New password').fill(NEW_PASSWORD);
  await other.getByLabel('Repeat password').fill(NEW_PASSWORD);
  await other.getByRole('button', { name: 'Save and continue' }).click();
  await signedIn(other);
  await synced(other);
  expect(await theoryRead(other)).toContain(LESSON_A.id);
});

test('2 MB of drafts saves to the account and loads in another browser', async ({ page, browser }) => {
  await page.goto('/');
  await page.evaluate((size) => {
    const now = new Date().toISOString();
    const state = { tasks: {}, drafts: { big: 'x'.repeat(size) }, draftTimes: { big: now }, theoryRead: {}, verifiedLinks: {}, undone: {} };
    localStorage.setItem('my-university:progress', JSON.stringify({ state, version: 1 }));
  }, BIG_DRAFT_CHARS);
  await markRead(page, LESSON_A);
  const login = uniqueLogin();
  await signUp(page, { login, addDevice: true });
  await signedIn(page);
  await synced(page);

  const other = await newPage(browser);
  await signIn(other, login);
  await synced(other);
  const length = await other.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('my-university:progress') ?? '{}') as { state?: { drafts?: { big?: string } } };
    return saved.state?.drafts?.big?.length ?? 0;
  });
  expect(length).toBe(BIG_DRAFT_CHARS);
});

test('the account pages fit a 375 px phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const fits = (): Promise<boolean> => page.evaluate(() => {
    const main = document.getElementById('main');
    return Boolean(main) && (main?.scrollWidth ?? 0) <= (main?.clientWidth ?? 0);
  });
  await page.goto('/account?mode=signup');
  expect(await fits()).toBe(true);
  await signUp(page, { login: uniqueLogin() });
  await signedIn(page);
  expect(await fits()).toBe(true);
});
