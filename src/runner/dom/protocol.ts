import type { ExecOutput } from '../harness';

/**
 * Messages between the page of a scripted web task and the app. The page runs in an iframe with
 * `sandbox="allow-scripts allow-forms"` and no `allow-same-origin`: it has its own opaque origin, so the learner's
 * script cannot read the app's storage (progress, the sync token) — and the app cannot read the page either.
 * Everything crosses with postMessage: the runtime inside the page (runtime.ts) runs the checks there.
 */
export const PAGE_CHANNEL = 'my-university:page';

/** "check" = hidden page for Check (fake timers, tests run on request); "preview" = the live Preview (real timers). */
export type PageMode = 'check' | 'preview';

/** What the app tells the page before any of its scripts run (an inline `window.__qaConfig`). */
export interface PageConfig {
  mode: PageMode;
  /** Id of the visit the checks run for (task.json `visits`); tests.js sees it as `visit`. */
  visit: string;
  /** localStorage contents when the page opens. */
  storage: Record<string, string>;
}

export type PageLogLevel = 'log' | 'info' | 'warn' | 'error';

export interface PageLog {
  level: PageLogLevel;
  text: string;
}

/** Something the page tried that the preview stops: following a link to another page, or sending a form. */
export type PageNote = 'link' | 'submit';

export interface PageRunOutput extends ExecOutput {
  /** Uncaught errors of the page's own script (in handlers too). */
  pageErrors: string[];
  /** What the page printed with console.log / warn / error. */
  pageLogs: PageLog[];
}

/** The page's global the loop guard of the compiler calls (src/runner/compiler.ts). */
export const LOOP_LIMIT_HOOK = '__qaLoopLimit';
/** A loop of the page's script that runs this many times is treated as endless and stopped. */
export const LOOP_LIMIT = 1_000_000;

/** Timer functions the runtime replaces on `window` with the fake clock in Check (the Preview keeps the real ones). */
export const PAGE_TIMER_NAMES = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame'] as const;

export type FromPage =
  | { channel: typeof PAGE_CHANNEL; type: 'ready' }
  | { channel: typeof PAGE_CHANNEL; type: 'log'; log: PageLog }
  | { channel: typeof PAGE_CHANNEL; type: 'error'; message: string }
  | { channel: typeof PAGE_CHANNEL; type: 'note'; note: PageNote }
  | { channel: typeof PAGE_CHANNEL; type: 'storage'; storage: Record<string, string> }
  | { channel: typeof PAGE_CHANNEL; type: 'resize'; id: number; width: number; height: number }
  | { channel: typeof PAGE_CHANNEL; type: 'results'; output: PageRunOutput };

export type ToPage = { channel: typeof PAGE_CHANNEL; type: 'run'; tests: string } | { channel: typeof PAGE_CHANNEL; type: 'resized'; id: number };

/** A message without its channel (the sender adds it) — one variant at a time, so each keeps its own fields. */
type WithoutChannel<T> = T extends unknown ? Omit<T, 'channel'> : never;
export type PageMessage = WithoutChannel<FromPage>;
export type AppMessage = WithoutChannel<ToPage>;

/** A message of this channel; each side knows which kind it receives (`isPageMessage<FromPage>` in the app). */
export function isPageMessage<T extends FromPage | ToPage>(data: unknown): data is T {
  return typeof data === 'object' && data !== null && (data as { channel?: unknown }).channel === PAGE_CHANNEL;
}
