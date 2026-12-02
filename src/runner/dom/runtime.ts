import { executeModules, format } from '../harness';
import { createFakeFetch, type FakeRequestInit } from '../fake-fetch';
import { pageGlobals } from '../web-globals';
import { createFakeClock } from './fake-timers';
import { createInteractions } from './interactions';
import { MemoryStorage, withNamedProperties } from './memory-storage';
import {
  LOOP_LIMIT,
  LOOP_LIMIT_HOOK,
  PAGE_CHANNEL,
  PAGE_TIMER_NAMES,
  isPageMessage,
  type PageConfig,
  type PageMessage,
  type PageLog,
  type PageLogLevel,
  type PageNote,
  type ToPage,
} from './protocol';

/**
 * Runs inside the sandboxed page of a scripted web task, before the learner's script (see web-page.ts →
 * buildScriptPage). It gives the page what a sandbox without an origin lacks — an in-memory localStorage, the offline
 * Gadgetly API as `fetch`, timers — reports console output and errors to the app, keeps links and forms inside the
 * page, and in Check mode runs tests.js here, next to the page's DOM, and posts the results back.
 */

declare global {
  interface Window {
    __qaConfig?: PageConfig;
  }
}

const config: PageConfig = window.__qaConfig ?? { mode: 'preview', visit: 'default', storage: {} };
const checking = config.mode === 'check';
/** A single test of tests.js may take this long (the tests themselves never wait for real time). */
const TEST_TIMEOUT_MS = 5000;
/** How many separate task turns `flush` waits: enough for fetch → json() → render chains to finish. */
const FLUSH_TURNS = 3;
/** setViewport waits this long at most for the new size to reach the page (the app resizes the frame). */
const RESIZE_WAIT_MS = 2000;
const LOG_LEVELS: PageLogLevel[] = ['log', 'info', 'warn', 'error'];
/**
 * Console lines and errors one page load keeps and sends to the app. A loop that logs on every turn runs up to
 * LOOP_LIMIT times — a million messages would freeze the app for seconds, again after every edit.
 */
const MAX_LINES = 500;
const LINES_CUT: PageLog = { level: 'warn', text: `… more than ${MAX_LINES} console lines: the rest are not shown.` };

const post = (message: PageMessage): void => {
  window.parent.postMessage({ channel: PAGE_CHANNEL, ...message }, '*');
};

const pageErrors: string[] = [];
const pageLogs: PageLog[] = [];

function reportError(error: unknown): void {
  if (pageErrors.length >= MAX_LINES) return;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  pageErrors.push(message);
  if (!checking) post({ type: 'error', message });
}

/* ---------- console ---------- */

const realConsole = { ...console };

/*
 * A console format placeholder: matches "%s", "%d", "%o", "%c" and "%%", rejects "%x" and the "%" of "100% ".
 * https://regex101.com/?regex=%25%5BsdifoOc%25%5D&flags=g
 */
const FORMAT_PLACEHOLDER = /%[sdifoOc%]/g;
const show = (value: unknown): string => (typeof value === 'string' ? value : format(value));

/** One console line as the browser prints it: `console.log('Hi %s', name)` → "Hi Olena" (React's warnings use %s). */
function consoleText(args: unknown[]): string {
  const [first, ...rest] = args;
  if (typeof first !== 'string' || !first.includes('%')) return args.map(show).join(' ');
  const queue = [...rest];
  const fill = (placeholder: string): string => {
    if (placeholder === '%%') return '%';
    const value = queue.shift();
    // %c styles the text in DevTools: the style itself is not printed.
    return placeholder === '%c' ? '' : show(value);
  };
  return [first.replace(FORMAT_PLACEHOLDER, fill), ...queue.map(show)].join(' ');
}

LOG_LEVELS.forEach((level) => {
  Object.defineProperty(console, level, {
    configurable: true,
    writable: true,
    value: (...args: unknown[]) => {
      if (pageLogs.length > MAX_LINES) return;
      realConsole[level](...args);
      const log = pageLogs.length === MAX_LINES ? LINES_CUT : { level, text: consoleText(args) };
      pageLogs.push(log);
      if (!checking) post({ type: 'log', log });
    },
  });
});

/* ---------- storage ---------- */

let storageQueued = false;
const storage = withNamedProperties(
  new MemoryStorage(config.storage, () => {
    // One message per task turn, however many times a loop saves.
    if (checking || storageQueued) return;
    storageQueued = true;
    queueMicrotask(() => {
      storageQueued = false;
      post({ type: 'storage', storage: storage.snapshot() });
    });
  }),
);
Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
Object.defineProperty(window, 'sessionStorage', { configurable: true, value: new MemoryStorage({}) });

/* ---------- fetch: the offline Gadgetly API ---------- */

interface FetchCall {
  method: string;
  url: string;
  body: unknown;
}
const fetchCalls: FetchCall[] = [];
const fakeFetch = createFakeFetch();
/** The broken endpoint of the fake API: answers 500 with a JSON error. */
const SERVER_ERROR_URL = 'https://api.gadgetly.test/api/broken';

/**
 * How the fake API answers right now — the checks switch it to see the page's loading and error states:
 * "paused" holds every request until resumeFetch(), "offline" rejects like a lost connection, "server-error" answers 500.
 */
type FetchMode = 'normal' | 'paused' | 'offline' | 'server-error';
let fetchMode: FetchMode = 'normal';
const heldRequests: (() => void)[] = [];

/** Resolves once resumeFetch() releases the requests that were made while the API was paused. */
const released = (): Promise<void> => new Promise((resolve) => heldRequests.push(resolve));

const answer = async (url: string, init?: FakeRequestInit): ReturnType<typeof fakeFetch> => {
  if (fetchMode === 'offline') throw new TypeError('Failed to fetch');
  if (fetchMode === 'server-error') return fakeFetch(SERVER_ERROR_URL);
  if (fetchMode === 'paused') await released();
  return fakeFetch(url, init);
};

const fetchControls = {
  /** Requests wait (the page shows its loading state) until resumeFetch(). */
  pauseFetch: () => {
    fetchMode = 'paused';
  },
  /** Answers every waiting request and goes back to normal. */
  resumeFetch: async () => {
    fetchMode = 'normal';
    heldRequests.splice(0).forEach((release) => release());
    await clock.settle();
  },
  /** From now on requests fail: "offline" (a network error) or "server-error" (status 500). */
  breakFetch: (kind: 'offline' | 'server-error' = 'offline') => {
    fetchMode = kind;
  },
  fixFetch: () => {
    fetchMode = 'normal';
  },
};
const parseBody = (body: unknown): unknown => {
  if (typeof body !== 'string') return body ?? null;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
};
Object.defineProperty(window, 'fetch', {
  configurable: true,
  writable: true,
  value: (input: unknown, init?: FakeRequestInit) => {
    const url = String(input);
    fetchCalls.push({ method: (init?.method ?? 'GET').toUpperCase(), url, body: parseBody(init?.body) });
    return answer(url, init);
  },
});

/* ---------- dialogs the sandbox does not allow ---------- */

const dialogNote = (name: string, text: unknown): void => {
  console.warn(`${name}(${text === undefined ? '' : JSON.stringify(String(text))}) — dialogs are not available in this page; use <dialog> instead.`);
};
Object.defineProperty(window, 'alert', { configurable: true, value: (text?: unknown) => dialogNote('alert', text) });
Object.defineProperty(window, 'confirm', {
  configurable: true,
  value: (text?: unknown) => {
    dialogNote('confirm', text);
    return true;
  },
});
Object.defineProperty(window, 'prompt', {
  configurable: true,
  value: (text?: unknown) => {
    dialogNote('prompt', text);
    return null;
  },
});

/* ---------- errors and the loop guard ---------- */

window.addEventListener('error', (event) => reportError(event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
Object.defineProperty(window, LOOP_LIMIT_HOOK, {
  configurable: true,
  value: () => reportError(new Error(`A loop ran more than ${LOOP_LIMIT.toLocaleString('en')} times and was stopped. Is it endless?`)),
});

/* ---------- links and forms stay inside the page ---------- */

const note = (kind: PageNote): void => {
  if (!checking) post({ type: 'note', note: kind });
};
// Bubble phase on window: runs after the page's own handlers, so a handler that calls preventDefault() wins.
window.addEventListener('click', (event) => {
  const link = (event.target as Element | null)?.closest?.('a[href]');
  const href = link?.getAttribute('href') ?? '';
  if (!link || href.startsWith('#') || event.defaultPrevented) return;
  event.preventDefault();
  note('link');
});
window.addEventListener('submit', (event) => {
  // <form method="dialog"> only closes its <dialog>: that is not a page load, so it is left alone.
  const dialogForm = (event.target as HTMLFormElement | null)?.method === 'dialog';
  if (event.defaultPrevented || dialogForm) return;
  event.preventDefault();
  note('submit');
});

/* ---------- timers ---------- */

/** One separate task turn (a message, not a timer — so it is not slowed down in a background tab). */
const nextTurn = (): Promise<void> =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });

async function flushTurns(turns: number): Promise<void> {
  if (turns <= 0) return;
  await nextTurn();
  await flushTurns(turns - 1);
}

/*
 * A <dialog>'s `close` event: Chromium fires it with the next rendered frame, and the hidden page of Check never
 * renders (an off-screen frame of another origin is not drawn, and a background tab draws nothing). So in Check the
 * runtime delivers an owed close event itself, and swallows the browser's own one if it comes later — the page's
 * handlers run exactly once either way.
 */
const owedClose = new Set<HTMLDialogElement>();
const deliveredClose = new WeakSet<HTMLDialogElement>();
if (checking) {
  new MutationObserver((records) => {
    records.forEach((record) => {
      const dialog = record.target as HTMLDialogElement;
      if (dialog.localName === 'dialog' && record.oldValue !== null && !dialog.open) owedClose.add(dialog);
    });
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['open'], attributeOldValue: true });
  window.addEventListener(
    'close',
    (event) => {
      const dialog = event.target as HTMLDialogElement;
      if (event.isTrusted && deliveredClose.has(dialog)) {
        deliveredClose.delete(dialog);
        event.stopImmediatePropagation();
        return;
      }
      owedClose.delete(dialog);
    },
    true,
  );
}

function deliverOwedCloseEvents(): void {
  [...owedClose].forEach((dialog) => {
    owedClose.delete(dialog);
    deliveredClose.add(dialog);
    dialog.dispatchEvent(new Event('close'));
  });
}

async function flush(): Promise<void> {
  await flushTurns(FLUSH_TURNS);
  if (owedClose.size === 0) return;
  deliverOwedCloseEvents();
  await flushTurns(FLUSH_TURNS);
}

const clock = createFakeClock(reportError, () => flush());
// Check: the page's timers run on the fake clock, whether it calls setTimeout, window.setTimeout or globalThis.setTimeout.
if (checking) {
  PAGE_TIMER_NAMES.forEach((name) => Object.defineProperty(window, name, { configurable: true, writable: true, value: clock.timers[name] }));
}

/* ---------- Check: run tests.js next to the page ---------- */

let resizeId = 0;
const resizeWaiters = new Map<number, () => void>();

/** The app resizes the frame; the page waits until its own viewport has the new width. */
async function setViewport(width: number, height?: number): Promise<void> {
  const id = ++resizeId;
  const answered = new Promise<void>((resolve) => resizeWaiters.set(id, resolve));
  post({ type: 'resize', id, width, height: height ?? window.innerHeight });
  await answered;
  const started = Date.now();
  const settled = async (): Promise<void> => {
    if (window.innerWidth === width || Date.now() - started > RESIZE_WAIT_MS) return;
    await nextTurn();
    await settled();
  };
  await settled();
  void document.documentElement.getBoundingClientRect();
}

async function runTests(tests: string): Promise<void> {
  const helpers = {
    ...pageGlobals(document, window, setViewport),
    ...createInteractions(window, clock.settle),
    tick: clock.tick,
    settle: clock.settle,
    now: clock.now,
    visit: config.visit,
    localStorage: storage,
    pageLogs: () => pageLogs.map((log) => log.text),
    /** console.warn / console.error lines only — React's warnings (a list without keys…) are console.error. */
    pageWarnings: () => pageLogs.filter((log) => log.level === 'warn' || log.level === 'error').map((log) => log.text),
    pageErrors: () => [...pageErrors],
    fetchCalls: () => fetchCalls.map((call) => ({ ...call })),
    ...fetchControls,
  };
  const output = await executeModules({ modules: { '/tests.js': tests }, entry: '/tests.js', collectTests: true, testTimeoutMs: TEST_TIMEOUT_MS }, helpers);
  post({ type: 'results', output: { ...output, pageErrors: [...pageErrors], pageLogs: [...pageLogs] } });
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || !isPageMessage<ToPage>(event.data)) return;
  const message = event.data;
  if (message.type === 'run' && checking) void runTests(message.tests);
  if (message.type === 'resized') resizeWaiters.get(message.id)?.();
});

window.addEventListener('load', () => {
  void (async () => {
    if (checking) await clock.settle();
    post({ type: 'ready' });
  })();
});
