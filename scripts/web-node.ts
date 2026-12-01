import { build, type Plugin } from 'esbuild';
import { hasLocalChromium, labBrowsersDir } from '../server/lab-common';
import { bundleFrameRuntime } from '../server/frame-runtime-build';
import type { WebCheckResult, checkWebTask } from '../src/runner/web';
import type { CompiledScript, checkScriptWebTask } from '../src/runner/dom/frame-check';
import type { WebFile, WebRule, WebVisit } from '../src/content/schema';

/**
 * Web page tasks in Node (npm run validate): the app's own checkers (src/runner/web.ts for pages without scripts,
 * src/runner/dom/frame-check.ts for pages with main.ts), bundled with esbuild, run inside a headless Chromium from
 * lab/.browsers on a page with a real origin — so the sandboxed iframes, layout and computed styles behave exactly as
 * in the learner's browser.
 */

/** A made-up origin answered by page.route: the iframe needs a same-origin parent, about:blank has none. */
const CHECK_ORIGIN = 'http://qa-web.test/';
const BLANK_PAGE = '<!doctype html><html><head><title>web checks</title></head><body></body></html>';
const FRAME_RUNTIME_MODULE = 'virtual:frame-runtime';

declare global {
  interface Window {
    __qaWeb?: { checkWebTask: typeof checkWebTask; checkScriptWebTask: typeof checkScriptWebTask };
  }
}

type Files = Partial<Record<WebFile, string>>;

export interface WebRunner {
  check(learner: Files, support: Files, tests: string, width: number, rules: WebRule[]): Promise<WebCheckResult>;
  checkScript(learner: Files, support: Files, tests: string, width: number, rules: WebRule[], compiled: CompiledScript, visits: WebVisit[]): Promise<WebCheckResult>;
  close(): Promise<void>;
}

export type WebRunnerStart = { runner: WebRunner } | { unavailable: string };

/** Answers `import runtime from 'virtual:frame-runtime'` with the bundled runtime, as the Vite plugin does in the app. */
function frameRuntimePlugin(code: string): Plugin {
  return {
    name: 'frame-runtime',
    setup(builder) {
      // Exactly the virtual module id: matches "virtual:frame-runtime", rejects "virtual:frame-runtime2".
      // https://regex101.com/?regex=%5Evirtual%3Aframe-runtime%24
      builder.onResolve({ filter: /^virtual:frame-runtime$/ }, () => ({ path: FRAME_RUNTIME_MODULE, namespace: 'frame-runtime' }));
      // Any path in that namespace (there is only one): matches "virtual:frame-runtime". https://regex101.com/?regex=.*
      builder.onLoad({ filter: /.*/, namespace: 'frame-runtime' }, () => ({ contents: `export default ${JSON.stringify(code)};`, loader: 'js' }));
    },
  };
}

async function bundleChecker(root: string): Promise<string> {
  const runtime = await bundleFrameRuntime(root);
  const result = await build({
    stdin: {
      contents:
        "import { checkWebTask } from './src/runner/web';\nimport { checkScriptWebTask } from './src/runner/dom/frame-check';\nwindow.__qaWeb = { checkWebTask, checkScriptWebTask };\n",
      resolveDir: root,
      sourcefile: 'web-checker.ts',
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    write: false,
    logLevel: 'silent',
    plugins: [frameRuntimePlugin(runtime.code)],
  });
  return result.outputFiles[0]?.text ?? '';
}

const failure = (e: unknown): WebCheckResult => ({ passed: false, results: [], logs: [], ruleFailures: [], runtimeError: e instanceof Error ? e.message : String(e) });

/** Starts Chromium with the checker loaded, or says why it cannot (no Chromium in lab/.browsers). */
export async function startWebRunner(root: string): Promise<WebRunnerStart> {
  if (!hasLocalChromium(root)) return { unavailable: 'Chromium is not installed in lab/.browsers' };
  process.env.PLAYWRIGHT_BROWSERS_PATH = labBrowsersDir(root);
  const script = await bundleChecker(root);
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route(`${CHECK_ORIGIN}**`, (route) => route.fulfill({ contentType: 'text/html', body: BLANK_PAGE }));
  await page.goto(CHECK_ORIGIN);
  await page.addScriptTag({ content: script });

  const check: WebRunner['check'] = async (learner, support, tests, width, rules) => {
    try {
      return await page.evaluate(
        (args) => {
          const checker = window.__qaWeb;
          if (!checker) throw new Error('the web checker did not load');
          return checker.checkWebTask(args.learner, args.support, args.tests, args.width, args.rules);
        },
        { learner, support, tests, width, rules },
      );
    } catch (e) {
      return failure(e);
    }
  };
  const checkScript: WebRunner['checkScript'] = async (learner, support, tests, width, rules, compiled, visits) => {
    try {
      return await page.evaluate(
        (args) => {
          const checker = window.__qaWeb;
          if (!checker) throw new Error('the web checker did not load');
          return checker.checkScriptWebTask(args.learner, args.support, args.tests, args.width, args.rules, args.compiled, args.visits);
        },
        { learner, support, tests, width, rules, compiled, visits },
      );
    } catch (e) {
      return failure(e);
    }
  };
  return { runner: { check, checkScript, close: () => browser.close() } };
}
