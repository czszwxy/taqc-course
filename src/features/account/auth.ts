import { emptyProgress } from '../progress/store';
import { AUTH_STORAGE_KEY, getSupabase } from './client';
import {
  accountError,
  AccountError,
  accountSyncNow,
  applyProgress,
  forgetAccount,
  hasUnsyncedChanges,
  restoreGuest,
  stashGuest,
  useAccount,
  type AccountUser,
} from './accountSync';
import { authEmailFor, MIN_PASSWORD_LENGTH, normalizeEmail, normalizeLogin, type SignUpForm } from './rules';
import { tr, type Dict } from '../../i18n';

/**
 * Sign up, sign in and sign out. Every account signs in to Supabase with the stand-in address of its login
 * (rules.ts). There is no sign-in by email: a lookup "email → login" would tell anyone whether an email has an account.
 */

const HTTP_TOO_MANY_REQUESTS = 429;

interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

/** Messages are read when the error happens, in the interface language of that moment. */
const errors = (): Dict['account']['errors'] => tr().account.errors;

const CODE_MESSAGES: Record<string, [() => string, string?]> = {
  invalid_credentials: [() => errors().wrongCredentials, 'password'],
  validation_failed: [() => errors().wrongCredentials, 'password'],
  email_address_invalid: [() => errors().wrongCredentials, 'password'],
  user_already_exists: [() => errors().loginTaken, 'login'],
  email_exists: [() => errors().loginTaken, 'login'],
  weak_password: [() => tr().rules.shortPassword(MIN_PASSWORD_LENGTH), 'password'],
  same_password: [() => tr().rules.samePassword, 'password'],
  captcha_failed: [() => errors().captchaFailed],
};

function authError(error: AuthErrorLike): AccountError {
  if (error.status === HTTP_TOO_MANY_REQUESTS || error.code?.startsWith('over_')) return new AccountError(errors().tooMany);
  const known = error.code ? CODE_MESSAGES[error.code] : undefined;
  return known ? new AccountError(known[0](), 'other', known[1]) : accountError(error);
}

/** Puts this browser's signed-out progress aside and makes the account the working copy, then syncs. */
async function begin(user: AccountUser, addDeviceProgress: boolean, settingsWin: boolean): Promise<void> {
  const current = useAccount.getState().user;
  // Signing in again to the same account (its session ended): keep everything and just sync.
  if (current?.id === user.id) {
    useAccount.setState({ user });
    await accountSyncNow();
    return;
  }
  if (current) await signOut(true);
  stashGuest();
  if (!addDeviceProgress) applyProgress(emptyProgress());
  useAccount.setState({ user, rev: undefined, epoch: undefined, changes: 1, syncedChanges: 0, settingsAt: settingsWin ? new Date().toISOString() : '', status: 'idle' }, true);
  await accountSyncNow();
}

/** `captchaToken`: the Turnstile token of the form (Captcha.tsx); Supabase checks it when the project turns the check on. */
export async function signUp(form: SignUpForm, addDeviceProgress: boolean, captchaToken?: string): Promise<void> {
  const login = normalizeLogin(form.login);
  const email = form.withEmail ? normalizeEmail(form.email) : '';
  const firstName = form.firstName.trim();
  const lastName = form.lastName.trim();
  const supabase = await getSupabase();
  // Only the login is checked: whether an email is in use is never revealed. p_email stays for the function's signature.
  const taken = await supabase.rpc('account_taken', { p_login: login, p_email: '' }).single<{ login_taken: boolean }>();
  if (taken.error) throw authError(taken.error);
  if (taken.data.login_taken) throw new AccountError(errors().loginTaken, 'other', 'login');
  const { data, error } = await supabase.auth.signUp({
    email: authEmailFor(login),
    password: form.password,
    options: { data: { login, first_name: firstName, last_name: lastName, email }, captchaToken },
  });
  if (error) throw authError(error);
  // No session means the project asks for email confirmation, which stand-in addresses can never pass.
  if (!data.user || !data.session) throw new AccountError(errors().misconfigured);
  await begin({ id: data.user.id, login, firstName, lastName, ...(email ? { email } : {}) }, addDeviceProgress, true);
}

type Supabase = Awaited<ReturnType<typeof getSupabase>>;

/** Loads the profile of the signed-in account and makes it the working copy. */
async function finishSignIn(supabase: Supabase, userId: string, addDeviceProgress: boolean): Promise<void> {
  const profile = await supabase.from('profiles').select('login, email, first_name, last_name').eq('id', userId).single<{ login: string; email: string | null; first_name: string; last_name: string }>();
  if (profile.error) throw accountError(profile.error);
  const { first_name: firstName, last_name: lastName, email } = profile.data;
  await begin({ id: userId, login: profile.data.login, firstName, lastName, ...(email ? { email } : {}) }, addDeviceProgress, false);
}

const MS_PER_HOUR = 3_600_000;
/** The owner's temporary password works for one hour (temporary_password_lifetime in supabase/migrations). */
const TEMPORARY_PASSWORD_MS = MS_PER_HOUR;

/**
 * 'new-password': the account signed in with the owner's temporary password (supabase/reset-password.sql). It cannot
 * read its progress until it has its own password, so the page asks for one (setPasswordAfterReset).
 */
export type SignInResult = 'done' | 'new-password';

export async function signIn(identifier: string, password: string, addDeviceProgress: boolean, captchaToken?: string): Promise<SignInResult> {
  const login = normalizeLogin(identifier);
  const supabase = await getSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({ email: authEmailFor(login), password, options: { captchaToken } });
  if (error) throw authError(error);
  const resetAt: unknown = data.user.app_metadata['password_reset_at'];
  if (typeof resetAt === 'string') {
    if (Date.now() - Date.parse(resetAt) <= TEMPORARY_PASSWORD_MS) return 'new-password';
    await supabase.auth.signOut({ scope: 'local' });
    throw new AccountError(errors().resetExpired);
  }
  await finishSignIn(supabase, data.user.id, addDeviceProgress);
  return 'done';
}

/** After a sign-in with the temporary password: sets the learner's own password, then signs in for real. */
export async function setPasswordAfterReset(next: string, addDeviceProgress: boolean): Promise<void> {
  const supabase = await getSupabase();
  const { error } = await supabase.auth.updateUser({ password: next });
  // The server refuses once the hour has passed (the code-less database error of handle_password_change).
  if (error) throw error.code && error.code !== 'unexpected_failure' ? authError(error) : new AccountError(errors().resetExpired);
  // A fresh token without the reset stamp, so the account can read its progress.
  const refreshed = await supabase.auth.refreshSession();
  if (refreshed.error) throw authError(refreshed.error);
  if (!refreshed.data.user) throw new AccountError(errors().sessionEnded);
  await finishSignIn(supabase, refreshed.data.user.id, addDeviceProgress);
}

/** Leaves the new-password step: the temporary sign-in must not stay in a shared browser. */
export async function cancelReset(): Promise<void> {
  const supabase = await getSupabase();
  await supabase.auth.signOut({ scope: 'local' });
}

/**
 * Checks the current password by signing in with it, then sets the new one. Supabase Auth ends every other session of
 * the account when the password changes, so a device that knew the old password has to sign in again.
 */
export async function changePassword(current: string, next: string, captchaToken?: string): Promise<void> {
  const { user } = useAccount.getState();
  if (!user) throw new AccountError(errors().sessionEnded);
  const supabase = await getSupabase();
  const check = await supabase.auth.signInWithPassword({ email: authEmailFor(user.login), password: current, options: { captchaToken } });
  if (check.error?.code === 'invalid_credentials') throw new AccountError(errors().wrongPassword, 'other', 'current');
  if (check.error) throw authError(check.error);
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw authError(error);
}

/**
 * Saves once more, then removes the account's progress from this browser and brings back what the browser had before
 * signing in. Returns 'unsynced' (and changes nothing) when the last changes could not be saved, unless `force`.
 */
export async function signOut(force = false): Promise<'done' | 'unsynced'> {
  await accountSyncNow();
  const { status } = useAccount.getState();
  if (!force && (status === 'error' || hasUnsyncedChanges())) return 'unsynced';
  const supabase = await getSupabase();
  await supabase.auth.signOut({ scope: 'local' });
  // Offline, supabase-js keeps the session it could not revoke: never leave it behind in a shared browser.
  Object.keys(localStorage)
    .filter((key) => key.startsWith(AUTH_STORAGE_KEY))
    .forEach((key) => localStorage.removeItem(key));
  restoreGuest();
  forgetAccount();
  return 'done';
}
