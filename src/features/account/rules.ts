import type { EditorMode, Language, Theme } from '../progress/store';
import type { DailyGoal } from '../workdesk/goal';
import { en, type Dict } from '../../i18n/en';

/**
 * Pure rules of user accounts. Supabase Auth knows users only by email, so every account signs in with a stand-in
 * address made from its login (`.invalid` can never receive mail); the real email, if any, lives in the profile.
 */
export const AUTH_EMAIL_DOMAIN = 'users.my-university.invalid';
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_NAME_LENGTH = 50;
/**
 * A lowercased login: 3–30 of a–z 0-9 . _ - starting with a letter or digit. Matches "anna_k", "qa.2026"; rejects "ab", "-anna", "anna k".
 * https://regex101.com/?regex=%5E%5Ba-z0-9%5D%5Ba-z0-9._-%5D%7B2%2C29%7D%24&testString=anna_k
 */
const LOGIN_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/;
/**
 * A plausible email: something @ something . something, no spaces. Matches "anna@example.com"; rejects "anna@", "anna @x.io".
 * https://regex101.com/?regex=%5E%5B%5E%5Cs%40%5D%2B%40%5B%5E%5Cs%40%5D%2B%5C.%5B%5E%5Cs%40%5D%2B%24&testString=anna%40example.com
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SignUpForm {
  firstName: string;
  lastName: string;
  login: string;
  email: string;
  password: string;
  repeat: string;
  /** "With email" (true) or "Login only" (false). */
  withEmail: boolean;
}

type Field = Exclude<keyof SignUpForm, 'withEmail'> | 'identifier' | 'current';
export type FieldErrors = Partial<Record<Field, string>>;

/** The settings an account keeps: newer copy wins (see newerSettings). */
export interface SyncedSettings {
  theme: Theme;
  editorMode: EditorMode;
  currentCourseId?: string;
  goal: DailyGoal;
  /** Missing in rows saved before the language switch existed: the browser keeps its own then. */
  language?: Language;
  updatedAt: string;
}

export const normalizeLogin = (raw: string): string => raw.trim().toLowerCase();
export const normalizeEmail = (raw: string): string => raw.trim().toLowerCase();
export const authEmailFor = (login: string): string => `${login}@${AUTH_EMAIL_DOMAIN}`;
export const isEmail = (identifier: string): boolean => identifier.includes('@');

const errorsOf = (pairs: [Field, string | false][]): FieldErrors =>
  Object.fromEntries(pairs.filter((pair): pair is [Field, string] => pair[1] !== false));

/** Messages in the interface language: the page passes `t.rules`; English when called without (npm test). */
type RuleTexts = Dict['rules'];

function nameError(raw: string, empty: string, m: RuleTexts): string | false {
  const name = raw.trim();
  if (!name) return empty;
  return name.length > MAX_NAME_LENGTH && m.nameTooLong(MAX_NAME_LENGTH);
}

function emailError(raw: string, m: RuleTexts): string | false {
  const email = normalizeEmail(raw);
  if (!email) return m.email;
  return !EMAIL_PATTERN.test(email) && m.badEmail;
}

export function validateSignUp(form: SignUpForm, m: RuleTexts = en.rules): FieldErrors {
  return errorsOf([
    ['firstName', nameError(form.firstName, m.firstName, m)],
    ['lastName', nameError(form.lastName, m.lastName, m)],
    ['login', !LOGIN_PATTERN.test(normalizeLogin(form.login)) && m.badLogin(m.loginRule)],
    ['email', form.withEmail && emailError(form.email, m)],
    ['password', form.password.length < MIN_PASSWORD_LENGTH && m.shortPassword(MIN_PASSWORD_LENGTH)],
    ['repeat', form.repeat !== form.password && m.mismatch],
  ]);
}

/** Sign-in takes the login only: an email gets a hint instead of a request (no lookup that would reveal accounts). */
function identifierError(raw: string, m: RuleTexts): string | false {
  const login = raw.trim();
  if (!login) return m.identifier;
  return isEmail(login) && m.loginNotEmail;
}

export function validateSignIn(identifier: string, password: string, m: RuleTexts = en.rules): FieldErrors {
  return errorsOf([
    ['identifier', identifierError(identifier, m)],
    ['password', !password && m.password],
  ]);
}

function newPasswordError(current: string, next: string, m: RuleTexts): string | false {
  if (next.length < MIN_PASSWORD_LENGTH) return m.shortPassword(MIN_PASSWORD_LENGTH);
  return next === current && m.samePassword;
}

/** Changing the password: the current one (the server checks it), a new one long enough and different, repeated. */
export function validatePasswordChange(current: string, next: string, repeat: string, m: RuleTexts = en.rules): FieldErrors {
  return errorsOf([
    ['current', !current && m.password],
    ['password', newPasswordError(current, next, m)],
    ['repeat', repeat !== next && m.mismatch],
  ]);
}

/** The more recently changed copy of the settings (a missing copy always loses). */
export function newerSettings(a: SyncedSettings | undefined, b: SyncedSettings | undefined): SyncedSettings | undefined {
  if (!a) return b;
  if (!b) return a;
  return b.updatedAt > a.updatedAt ? b : a;
}
