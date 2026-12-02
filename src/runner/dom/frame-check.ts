import runtime from 'virtual:frame-runtime';
import type { CompileDiagnostic } from '../compiler';
import type { WebFile, WebRule, WebVisit } from '../../content/schema';
import { CHECK_FRAME_HEIGHT, type WebCheckResult } from '../web';
import { buildScriptPage, evaluateWebRules } from '../web-page';
import { PAGE_CHANNEL, isPageMessage, type AppMessage, type FromPage, type PageRunOutput } from './protocol';

/**
 * Check of a scripted web task (module 51+), from the app's side: for every visit, the page opens in a hidden iframe
 * with `sandbox="allow-scripts allow-forms"` (no allow-same-origin — the learner's script never reaches the app),
 * the runtime inside runs tests.js once the page has loaded, and the results come back by postMessage.
 * Used by the app (WebTaskView) and, bundled with esbuild, by scripts/web-node.ts inside the validator's Chromium.
 */

/** The runtime script of the page (src/runner/dom/runtime.ts bundled into one string). */
export const PAGE_RUNTIME = runtime;
/** Scripts and forms (so `submit` events fire), but no origin: no access to the app, its storage or cookies. */
export const SCRIPT_PAGE_SANDBOX = 'allow-scripts allow-forms';
/** A page that has not answered after this long (an endless loop, a test waiting for ever) is reported as timed out. */
const PAGE_TIMEOUT_MS = 15_000;
const HIDDEN_FRAME_STYLE = 'position:fixed;left:-20000px;top:0;border:0;pointer-events:none;';

/** Opens the page in a hidden frame, runs the checks in it and returns their output (null = no answer in time). */
function runVisit(page: string, tests: string, width: number): Promise<PageRunOutput | null> {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', SCRIPT_PAGE_SANDBOX);
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = `${HIDDEN_FRAME_STYLE}width:${width}px;height:${CHECK_FRAME_HEIGHT}px;`;
  frame.srcdoc = page;

  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const send = (message: AppMessage): void => {
      frame.contentWindow?.postMessage({ channel: PAGE_CHANNEL, ...message }, '*');
    };
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== frame.contentWindow || !isPageMessage<FromPage>(event.data)) return;
      const message = event.data;
      if (message.type === 'ready') {
        /*
         * The checks move focus inside the page (focus(), showModal()). Chrome refuses that to a frame of another
         * origin while the app's own page holds the focus, so the app hands the focus to the frame first. The live
         * Preview never does this: a page that focuses a field would pull the cursor out of the editor.
         */
        frame.focus({ preventScroll: true });
        send({ type: 'run', tests });
      }
      if (message.type === 'resize') {
        frame.style.setProperty('width', `${message.width}px`);
        frame.style.setProperty('height', `${message.height}px`);
        void frame.getBoundingClientRect();
        send({ type: 'resized', id: message.id });
      }
      if (message.type === 'results') finish(message.output);
    };
    const finish = (output: PageRunOutput | null): void => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      frame.remove();
      resolve(output);
    };
    timer = setTimeout(() => finish(null), PAGE_TIMEOUT_MS);
    window.addEventListener('message', onMessage);
    document.body.append(frame);
  });
}

export interface CompiledScript {
  /** JavaScript of main.ts / main.tsx; undefined when the compiler could not run. */
  js?: string;
  /** TypeScript errors in the page script (the page still runs with them, but Check does not pass). */
  diagnostics: CompileDiagnostic[];
  fatal?: string;
  /** React tasks: the React bundle (react-vendor.ts) the page loads before its script. */
  vendor?: string;
}

interface VisitRun {
  visit: WebVisit;
  output: PageRunOutput | null;
}

const prefixed = (visit: WebVisit, many: boolean, text: string): string => (many ? `${visit.label} › ${text}` : text);

/** Checks a scripted web task: code rules on the learner's files, TypeScript errors, then tests.js in every visit. */
export async function checkScriptWebTask(
  learner: Partial<Record<WebFile, string>>,
  support: Partial<Record<WebFile, string>>,
  tests: string,
  width: number,
  rules: WebRule[],
  compiled: CompiledScript,
  visits: WebVisit[],
): Promise<WebCheckResult> {
  const ruleFailures = evaluateWebRules(learner, rules);
  const codeErrors = compiled.diagnostics;
  const base = { ruleFailures, codeErrors, logs: [], pageLogs: [] };
  if (compiled.js === undefined) {
    return { ...base, passed: false, results: [], pageErrors: [], runtimeError: compiled.fatal ?? 'The page script could not be compiled.' };
  }
  const js = compiled.js;
  const files = { ...support, ...learner };
  // The page may take the focus (its script focuses a field, a dialog opens): give it back afterwards.
  const focusedBefore = document.activeElement;
  const runs = await visits.reduce<Promise<VisitRun[]>>(async (done, visit) => {
    const previous = await done;
    const page = buildScriptPage(files, js, PAGE_RUNTIME, { mode: 'check', visit: visit.id, storage: visit.localStorage }, compiled.vendor);
    return [...previous, { visit, output: await runVisit(page, tests, width) }];
  }, Promise.resolve([]));
  if (focusedBefore instanceof HTMLElement && focusedBefore.isConnected) focusedBefore.focus({ preventScroll: true });

  const many = visits.length > 1;
  const results = runs.flatMap(({ visit, output }) => (output?.results ?? []).map((r) => ({ ...r, name: prefixed(visit, many, r.name) })));
  const pageErrors = runs.flatMap(({ visit, output }) => (output?.pageErrors ?? []).map((e) => prefixed(visit, many, e)));
  const runtimeErrors = runs.flatMap(({ visit, output }) => (output?.runtimeError ? [prefixed(visit, many, output.runtimeError)] : []));
  const timedOut = runs.some(({ output }) => output === null || output.timedOut === true);
  const runtimeError = runtimeErrors.length > 0 ? runtimeErrors.join('\n') : undefined;
  const allGreen = results.length > 0 && results.every((r) => r.passed);
  const passed = allGreen && ruleFailures.length === 0 && codeErrors.length === 0 && pageErrors.length === 0 && !timedOut && runtimeError === undefined;
  return {
    ...base,
    passed,
    results,
    pageErrors,
    pageLogs: runs.flatMap(({ output }) => output?.pageLogs ?? []),
    timedOut,
    runtimeError,
  };
}
