import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

/**
 * The Turnstile check on sign-up and sign-in (src/features/account/Captcha.tsx). Runs only when asked for, because the
 * local Supabase must check captchas for it, and then the API tests of accounts.spec.ts cannot sign up without one
 * (supabase/README.md, "Testing the bot check"). Cloudflare's test keys: the site key always shows a passing check and
 * the secret accepts its dummy token.
 */

const SITE_KEY = process.env.E2E_TURNSTILE_SITE_KEY ?? '';
const SUPABASE_URL = process.env.E2E_SUPABASE_URL ?? '';
const PUBLISHABLE_KEY = process.env.E2E_PUBLISHABLE_KEY ?? '';
const PASSWORD = 'secret-pass-123';
const RADIX = 36;
const login = `cap${Date.now().toString(RADIX)}`;
const standIn = `${login}@users.my-university.invalid`;
const TURNSTILE_MS = 20_000;

test.skip(SITE_KEY === '', 'set E2E_TURNSTILE_SITE_KEY (and turn on captcha in the local Supabase) to run');

/** Waits until Turnstile has put its token into the form. */
const checkPassed = (page: Page): Promise<void> =>
  expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue('', { timeout: TURNSTILE_MS });

test('without a captcha token the server refuses to sign up', async () => {
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const result = await client.auth.signUp({ email: standIn, password: PASSWORD, options: { data: { login, first_name: 'T', last_name: 'L', email: '' } } });
  expect(result.error?.code).toBe('captcha_failed');
});

test('sign-up and sign-in pass the check in the browser', async ({ page, browser }) => {
  await page.goto('/account?mode=signup');
  await page.getByText('Login only', { exact: true }).click();
  await page.getByLabel('First name').fill('Test');
  await page.getByLabel('Last name').fill('Learner');
  await page.getByLabel('Login', { exact: true }).fill(login);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Repeat password').fill(PASSWORD);
  await checkPassed(page);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();

  const other = await (await browser.newContext()).newPage();
  await other.goto('/account');
  await other.getByLabel('Login', { exact: true }).fill(login);
  await other.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await checkPassed(other);
  await other.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(other.getByRole('heading', { name: 'Your account' })).toBeVisible();
});
