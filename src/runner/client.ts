import type { CompileDiagnostic, CompileResult } from './compiler';
import type { ScriptFile } from './web-page';
import type { ExecOutput, TestResult, LogEntry } from './harness';
import { HARNESS_DTS } from './harness-dts';
import { evaluateTestSuite, type MutantInfo, type SuiteResult } from './mutation';

export type { CompileDiagnostic, TestResult, LogEntry };
export type { SuiteResult, MutantResult } from './mutation';

type CompileReply = CompileResult & { id: number; fatal?: string };

let compileWorker: Worker | null = null;
let seq = 0;
const pending = new Map<number, (r: CompileReply) => void>();

function getCompileWorker(): Worker {
  if (!compileWorker) {
    compileWorker = new Worker(new URL('./compile.worker.ts', import.meta.url), { type: 'module' });
    compileWorker.onmessage = (e: MessageEvent<CompileReply>) => {
      const cb = pending.get(e.data.id);
      if (cb) {
        pending.delete(e.data.id);
        cb(e.data);
      }
    };
    compileWorker.onerror = (e) => {
      pending.forEach((cb, id) => cb({ id, diagnostics: [], outputs: {}, fatal: e.message || 'Compiler crashed' }));
      pending.clear();
      compileWorker?.terminate();
      compileWorker = null;
    };
  }
  return compileWorker;
}

function compile(files: Record<string, string>, dom = false): Promise<CompileReply> {
  const id = ++seq;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    getCompileWorker().postMessage({ id, files, dom });
  });
}

export interface ScriptCompileResult {
  /** The emitted JavaScript (also when there are type errors — the page still runs, like with a real dev server). */
  js?: string;
  diagnostics: CompileDiagnostic[];
  fatal?: string;
  /** React tasks (main.tsx): the React bundle the page loads before its script. */
  vendor?: string;
}

/** React for the pages of React tasks (~430 KB, development build) — downloaded only when a React task opens. */
async function loadReactBundle(): Promise<string> {
  const { default: code } = await import('virtual:frame-react');
  return code;
}

/**
 * Compiles the page script of a web page task with the browser's types: main.ts (module 51+) or main.tsx with
 * JSX and React's types (module 52+). The compiler sees it at `/<file>`, so its errors point at that file.
 */
export async function compilePageScript(code: string, file: ScriptFile = 'main.ts'): Promise<ScriptCompileResult> {
  const [c, vendor] = await Promise.all([compile({ [`/${file}`]: code }, true), file === 'main.tsx' ? loadReactBundle() : undefined]);
  if (c.fatal) return { diagnostics: [], fatal: c.fatal };
  return { js: c.outputs['/main.js'], diagnostics: c.diagnostics.filter((d) => d.category === 'error'), vendor };
}

/** Starts the compiler worker early so the first check is fast. */
export function warmUpCompiler(): void {
  void compile({ '/warmup.ts': 'export const ready: boolean = true;' });
}

/** A code run (all tests together) is stopped after this long — an endless loop must not hang the page. */
const EXEC_TIMEOUT_MS = 5000;

function execute(modules: Record<string, string>, entry: string, collectTests: boolean, timeoutMs = EXEC_TIMEOUT_MS): Promise<ExecOutput> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./exec.worker.ts', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => {
      worker.terminate();
      resolve({ results: [], logs: [], timedOut: true });
    }, timeoutMs);
    worker.onmessage = (e: MessageEvent<ExecOutput>) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      worker.terminate();
      resolve({ results: [], logs: [], runtimeError: e.message });
    };
    worker.postMessage({ modules, entry, collectTests });
  });
}

export interface CodeRule {
  kind: 'require' | 'forbid';
  pattern: string;
  flags?: string;
  message: string;
}

export interface CheckResult {
  passed: boolean;
  /** Type/syntax errors in the learner's file. */
  codeErrors: CompileDiagnostic[];
  /** Errors in the hidden tests file: usually a missing/misnamed export or a wrong signature. */
  interfaceErrors: CompileDiagnostic[];
  ruleFailures: string[];
  results: TestResult[];
  logs: LogEntry[];
  runtimeError?: string;
  timedOut?: boolean;
  fatal?: string;
}

/*
 * A block comment: matches "/* old code *\/" (also over several lines), rejects "a / b * c".
 * https://regex101.com/?regex=%5C%2F%5C*%5B%5Cs%5CS%5D*%3F%5C*%5C%2F&flags=g
 */
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//g;
/*
 * A line comment and what is before it: matches " // TODO" in "x = 1; // TODO", but not the "//" of
 * "https://api.gadgetly.test" (a ':' right before it). https://regex101.com/?regex=(%5E%7C%5B%5E%3A%5D)%5C%2F%5C%2F.*%24&flags=gm
 */
const LINE_COMMENT = /(^|[^:])\/\/.*$/gm;

export function stripComments(code: string): string {
  return code.replace(BLOCK_COMMENT, '').replace(LINE_COMMENT, '$1');
}

export function evaluateCodeRules(code: string, rules: CodeRule[]): string[] {
  const clean = stripComments(code);
  return rules
    .filter((r) => {
      /*
       * Task-defined pattern from content JSON, e.g. \.forEach\( (require forEach): matches "items.forEach(",
       * rejects "for (const item of items)". https://regex101.com/?regex=%5C.forEach%5C(&flags=m
       */
      const found = new RegExp(r.pattern, r.flags ?? 'm').test(clean);
      return (r.kind === 'require' && !found) || (r.kind === 'forbid' && found);
    })
    .map((r) => r.message);
}

/** Support files ("subject.ts" → code) as compiler paths ("/subject.ts" → code). */
function supportPaths(support: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(support).map(([name, code]) => [`/${name}`, code]));
}

function jsModules(outputs: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(outputs).filter(([p]) => p.endsWith('.js')));
}

export async function checkCode(solution: string, tests: string, rules: CodeRule[] = [], support: Record<string, string> = {}): Promise<CheckResult> {
  const c = await compile({ ...supportPaths(support), '/solution.ts': solution, '/tests.ts': tests, '/harness.d.ts': HARNESS_DTS });
  const base = { ruleFailures: evaluateCodeRules(solution, rules), results: [], logs: [] };
  if (c.fatal) return { ...base, passed: false, codeErrors: [], interfaceErrors: [], fatal: c.fatal };

  const errors = c.diagnostics.filter((d) => d.category === 'error');
  const codeErrors = errors.filter((d) => d.file === '/solution.ts' || d.file === '');
  const interfaceErrors = errors.filter((d) => d.file === '/tests.ts');

  const solutionJs = c.outputs['/solution.js'];
  const testsJs = c.outputs['/tests.js'];
  if (solutionJs === undefined || testsJs === undefined) {
    return { ...base, passed: false, codeErrors, interfaceErrors };
  }
  const run = await execute(jsModules(c.outputs), '/tests.js', true);
  const allTestsPass = run.results.length > 0 && run.results.every((r) => r.passed);
  const passed =
    allTestsPass && codeErrors.length === 0 && interfaceErrors.length === 0 && base.ruleFailures.length === 0 && !run.timedOut;
  return { ...base, ...run, passed, codeErrors, interfaceErrors };
}

export interface RunResult {
  codeErrors: CompileDiagnostic[];
  logs: LogEntry[];
  runtimeError?: string;
  timedOut?: boolean;
  fatal?: string;
}

/** Runs the learner's file on its own (no tests) and returns console output. */
export async function runCode(solution: string, support: Record<string, string> = {}): Promise<RunResult> {
  const c = await compile({ ...supportPaths(support), '/solution.ts': solution, '/harness.d.ts': HARNESS_DTS });
  if (c.fatal) return { codeErrors: [], logs: [], fatal: c.fatal };
  const codeErrors = c.diagnostics.filter((d) => d.category === 'error' && d.file === '/solution.ts');
  const js = c.outputs['/solution.js'];
  if (js === undefined) return { codeErrors, logs: [] };
  const run = await execute(jsModules(c.outputs), '/solution.js', false);
  return { codeErrors, logs: run.logs, runtimeError: run.runtimeError, timedOut: run.timedOut };
}

/** "Write the tests" tasks: run the learner's tests on subject.ts and on every mutant. */
export async function checkTests(
  tests: string,
  support: Record<string, string>,
  mutantCode: Record<string, string>,
  mutants: MutantInfo[],
  minTests?: number,
  rules: CodeRule[] = [],
): Promise<SuiteResult & { fatal?: string; ruleFailures: string[] }> {
  const ruleFailures = evaluateCodeRules(tests, rules);
  const deps = {
    compile: async (files: Record<string, string>) => {
      const r = await compile(files);
      if (r.fatal) throw new Error(r.fatal);
      return r;
    },
    execute: (req: { modules: Record<string, string>; entry: string; collectTests: boolean }) => execute(req.modules, req.entry, req.collectTests),
  };
  try {
    const r = await evaluateTestSuite(deps, { tests, support, mutantCode, mutants, minTests });
    return { ...r, passed: r.passed && ruleFailures.length === 0, ruleFailures };
  } catch (e) {
    return { passed: false, codeErrors: [], results: [], logs: [], tooFewTests: false, mutants: [], ruleFailures, fatal: e instanceof Error ? e.message : String(e) };
  }
}
