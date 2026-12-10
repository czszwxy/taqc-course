import { z } from 'zod';
import type { ProgressData } from './store';

/**
 * Checks the progress of an imported file (Settings → Import) before it replaces this browser's progress and, when
 * synced, the account's. A file can come from anyone, so only the known shape is kept: wrong types are refused and
 * unknown keys dropped. Pure, so `npm test` checks it (scripts/check-import.ts).
 */

/** Largest file accepted, the same as the account's limit on saved progress (supabase/migrations: progress_data_size). */
export const MAX_IMPORT_BYTES = 3_145_728;
const MAX_KEY = 500;
const MAX_TITLE = 300;

/**
 * An in-app path. Matches "/learn/11-ts-basics/02-variables"; rejects "//evil.example" and "https://evil.example".
 * https://regex101.com/?regex=%5E%2F(%3F!%2F)&testString=%2Flearn%2F11-ts-basics
 */
const APP_PATH = /^\/(?!\/)/;

const key = z.string().max(MAX_KEY);
/** A saved time as the app writes it (toISOString) or empty: a made-up value such as "9999" would win every later
    merge of drafts and lessons on every device (audit 2026-12-11). */
const date = z.union([z.iso.datetime(), z.literal('')]);
const count = z.number().int().nonnegative();

const taskSchema = z.object({
  status: z.enum(['attempted', 'solved']),
  attempts: count.default(0),
  failedAttempts: count.default(0),
  hintsUsed: count.default(0),
  solutionViewed: z.boolean().default(false),
  solvedAt: date.optional(),
  updatedAt: date.default(''),
});

const progressSchema = z.object({
  tasks: z.record(key, taskSchema),
  drafts: z.record(key, z.unknown()).default({}),
  draftTimes: z.record(key, date).default({}),
  theoryRead: z.record(key, date).default({}),
  verifiedLinks: z.record(key, z.union([date, z.boolean()])).default({}),
  undone: z.record(key, date).default({}),
  last: z.object({ path: z.string().max(MAX_TITLE).regex(APP_PATH), title: z.string().max(MAX_TITLE), at: date }).optional(),
});

/** Progress in the app's shape, or null when it is not one: for imported files and for the copies the gist and the account sync read. */
export function parseProgress(data: unknown): ProgressData | null {
  const result = progressSchema.safeParse(data);
  return result.success ? result.data : null;
}
