/**
 * Playwright lab: types and constants shared by the dev-server runner (server/lab-runner.ts),
 * the lab config (lab/playwright.config.ts) and the app (src/features/playwright).
 */

/** Dev-server route of the runner (Vite strips it from req.url inside the middleware). */
export const LAB_ROUTE = '/__lab';

/** The app's own origin: the Bug Playground pages the tests open. Same fixed port as DEV_PORT in vite.config.ts. */
export const LAB_BASE_URL = 'http://localhost:5173';

/*
 * Host of a request made on this computer: matches "localhost:5173", "127.0.0.1:4173", "[::1]:5175", rejects
 * "rebind.evil.example:5173" (a DNS-rebinding page sends its own domain). https://regex101.com/?regex=%5E(localhost%7C127%5C.0%5C.0%5C.1%7C%5C%5B%3A%3A1%5C%5D)(%3A%5Cd%2B)%3F%24
 */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * The lab runs code and the mock API holds the graded runs' data, so both serve only the app's own pages and local
 * tools (pytest, Playwright, requests send no Origin). A browser page on ANY other origin is refused, including
 * another localhost port: a page of the learner's own practice app on :8000 must not start lab runs (audit 2026-12-11).
 */
export function isLocalRequest(host: string | undefined, origin: string | undefined): boolean {
  if (host === undefined || !LOCAL_HOST.test(host)) return false;
  return origin === undefined || origin === `http://${host}`;
}

/** Legacy localStorage fallback for withLabMode(); graded runs put "qa-lab-bugs=<none|bugId>" into the user agent instead. */
export const LAB_BUGS_KEY = 'qa-lab:bugs';
export const LAB_NO_BUGS = 'none';

/*
 * Bug marker that graded runs append to the browser / request user agent.
 * Matches "Mozilla/5.0 … Chrome/158 qa-lab-bugs=emailCase" (captures "emailCase"), rejects a user agent without it.
 * https://regex101.com/?regex=qa-lab-bugs%3D(%5BA-Za-z0-9%2C%5D%2B)
 */
const LAB_AGENT_MARKER = /qa-lab-bugs=([A-Za-z0-9,]+)/;

/** "none", a bug id or a comma list taken from the user agent; null when the request is not part of a graded run. */
export function labBugsFromUserAgent(userAgent: string | undefined): string | null {
  return LAB_AGENT_MARKER.exec(userAgent ?? '')?.[1] ?? null;
}

/** Turns on exactly the selected bugs (all off for "none"); without a selection the flags stay as they are. */
export function applyLabBugs<T extends Record<string, boolean>>(bugs: T, selection: string | null): T {
  if (selection === null) return bugs;
  const enabled = new Set(selection.split(','));
  return Object.fromEntries(Object.keys(bugs).map((id) => [id, enabled.has(id)])) as T;
}

/** Project (page variant) names in a graded run. */
export const LAB_CORRECT_PROJECT = 'correct';
export const LAB_BUG_PREFIX = 'bug:';

/** typescript = @playwright/test (lab/playwright.config.ts); python = pytest + pytest-playwright (lab/.venv). */
export type LabLanguage = 'typescript' | 'python';
export const LAB_LANGUAGES: readonly LabLanguage[] = ['typescript', 'python'];

export interface LabRunRequest {
  /** The learner's spec file (a TypeScript spec or a Python test module). */
  code: string;
  /** Bug ids to run against — one extra project per bug, next to the correct page. Empty = correct page only. */
  bugs: string[];
  /** Default: typescript. */
  language?: LabLanguage;
}

export type LabTestStatus = 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';

export interface LabTestResult {
  /** "describe › test" title. */
  title: string;
  status: LabTestStatus;
  durationMs: number;
  error?: string;
}

export interface LabProjectResult {
  name: string;
  /** null for the correct page. */
  bug: string | null;
  tests: LabTestResult[];
}

export type LabRunResult =
  | { ok: true; projects: LabProjectResult[]; errors: string[]; durationMs: number }
  | { ok: false; reason: 'setup' | 'busy' | 'error'; message: string };

export interface LabStatus {
  ready: boolean;
  message: string;
}

/*
 * A file of a lab Python task's project: matches "solution.py", "shop/views.py", "shop/templates/shop/list.html";
 * rejects "../x.py", "/etc/x.py", "shop\\views.py", "notes.txt".
 * https://regex101.com/?regex=%5E(%3F%3A%5BA-Za-z_%5D%5Cw*%5C%2F)*%5BA-Za-z_%5D%5B%5Cw-%5D*%5C.(%3F%3Apy%7Chtml)%24
 */
export const PROJECT_FILE = /^(?:[A-Za-z_]\w*\/)*[A-Za-z_][\w-]*\.(?:py|html)$/;

/* ---------- Python tasks that run in the lab venv (`"runtime": "lab"`: FastAPI, Django) ---------- */

/** One pytest run ("test": the hidden tests.py on the files) or one program run ("run": python <entry>). */
export interface LabPythonJob {
  kind: 'test' | 'run';
  /** File name (may contain folders, e.g. "app/main.py") → source. */
  files: Record<string, string>;
  entry: string;
}

export interface LabPythonRequest {
  jobs: LabPythonJob[];
}

/** One result per job, in the same shape as the browser (Pyodide) runner. */
export interface LabPythonResult {
  error: string | null;
  tests: { name: string; passed: boolean; error: string; hint: string }[];
  stdout: string;
  timedOut?: boolean;
}

export type LabPythonResponse = { ok: true; results: LabPythonResult[] } | { ok: false; reason: 'setup' | 'busy' | 'error'; message: string };

/** A pytest run of a lab Python task is stopped after this long (an endless loop, a server that never stops). */
export const LAB_PYTHON_TEST_TIMEOUT_MS = 30_000;
/** Run (python solution.py) is stopped sooner: a file that starts uvicorn.run(...) would never finish. */
export const LAB_PYTHON_RUN_TIMEOUT_MS = 10_000;
