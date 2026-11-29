import { useEffect, useMemo, useRef, useState } from 'react';
import { CodeEditor, EditorModeToggle, useSimpleEditor, type CodeEditorHandle } from '../../components/CodeEditor';
import type { CodeTask } from '../../content/schema';
import { loadTaskCode } from '../../content/loader';
import { useProgress } from '../progress/store';
import {
  checkCode,
  checkTests,
  runCode,
  warmUpCompiler,
  type CheckResult,
  type CompileDiagnostic,
  type LogEntry,
  type SuiteResult,
} from '../../runner/client';
import { TS_TIPS } from '../../runner/ts-tips';
import { CodeBlock, Markdown } from '../../components/Markdown';
import { Callout } from '../../components/ui';
import { useAsync } from '../../lib/useAsync';
import { Collapsible, ExplanationPanel, HintsPanel, NextActions } from './shared';
import type { TaskViewProps } from './types';
import { useT } from '../../i18n';
import { Rich } from '../../i18n/Rich';


const DRAFT_SAVE_DELAY_MS = 400;
/** The author's solution can be revealed after this many failed checks (or earlier with a confirmation). */
const ATTEMPTS_BEFORE_SOLUTION = 3;

/** Text colour of a console line by its level. */
const LOG_LEVEL_CLASS: Partial<Record<LogEntry['level'], string>> = { error: 'text-bad', warn: 'text-warn' };

interface ConsoleOutput {
  source: 'run' | 'check';
  logs: LogEntry[];
  codeErrors: CompileDiagnostic[];
  runtimeError?: string;
  timedOut?: boolean;
}

export default function CodeTaskView({ ct, header, onSimilar, next }: TaskViewProps) {
  const task = ct.task as CodeTask;
  const files = useAsync(() => loadTaskCode(ct.id), [ct.id]);
  const progress = useProgress((s) => s.tasks[ct.id]);
  const recordAttempt = useProgress((s) => s.recordAttempt);
  const saveDraft = useProgress((s) => s.saveDraft);
  const markSolutionViewed = useProgress((s) => s.markSolutionViewed);

  const codeRef = useRef('');
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const [busy, setBusy] = useState<null | 'check' | 'run'>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [suite, setSuite] = useState<(SuiteResult & { fatal?: string; ruleFailures: string[] }) | null>(null);
  const testsMode = task.mode === 'tests';
  const fileName = testsMode ? 'tests.ts' : 'solution.ts';
  const [consoleOut, setConsoleOut] = useState<ConsoleOutput | null>(null);
  const [panel, setPanel] = useState<'results' | 'console'>('results');
  const [showSolution, setShowSolution] = useState(false);
  const t = useT();

  useEffect(() => warmUpCompiler(), []);

  // Support files become Monaco models next to the editor file, so `import … from './subject'` resolves in the editor.
  // Only the full editor needs them, so Monaco is loaded here only when it is shown (phones skip ~3 MB).
  const simpleEditor = useSimpleEditor();
  useEffect(() => {
    if (!files.data || simpleEditor) return undefined;
    const support = Object.entries(files.data.support);
    const created: { dispose: () => void }[] = [];
    const state = { active: true };
    const createModels = async (): Promise<void> => {
      const { monaco } = await import('../../monaco/setup');
      if (!state.active) return;
      support.forEach(([name, code]) => {
        const uri = monaco.Uri.parse(`file:///${ct.id}/${name}`);
        created.push(monaco.editor.getModel(uri) ?? monaco.editor.createModel(code, 'typescript', uri));
      });
    };
    void createModels();
    return () => {
      state.active = false;
      created.forEach((m) => m.dispose());
    };
  }, [files.data, ct.id, simpleEditor]);

  const initialCode = useMemo(() => {
    if (!files.data) return '';
    const d = useProgress.getState().drafts[ct.id];
    return typeof d === 'string' ? d : files.data.starter;
  }, [files.data, ct.id]);

  useEffect(() => {
    codeRef.current = initialCode;
  }, [initialCode]);

  const onChange = (v?: string) => {
    codeRef.current = v ?? '';
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveDraft(ct.id, codeRef.current), DRAFT_SAVE_DELAY_MS);
  };

  const doCheck = async () => {
    if (!files.data || busy) return;
    setBusy('check');
    setPanel('results');
    saveDraft(ct.id, codeRef.current);
    if (testsMode) {
      const r = await checkTests(codeRef.current, files.data.support, files.data.mutants, task.mutants, task.minTests, task.codeRules);
      setSuite(r);
      setConsoleOut({ source: 'check', logs: r.logs, codeErrors: [], runtimeError: r.runtimeError, timedOut: r.timedOut });
      setBusy(null);
      recordAttempt(ct.id, r.passed);
      return;
    }
    const r = await checkCode(codeRef.current, files.data.tests, task.codeRules, files.data.support);
    setResult(r);
    setConsoleOut({ source: 'check', logs: r.logs, codeErrors: [], runtimeError: r.runtimeError, timedOut: r.timedOut });
    setBusy(null);
    recordAttempt(ct.id, r.passed);
  };

  const doRun = async () => {
    if (busy) return;
    setBusy('run');
    setPanel('console');
    const r = await runCode(codeRef.current, files.data?.support ?? {});
    setConsoleOut({ source: 'run', logs: r.logs, codeErrors: r.codeErrors, runtimeError: r.runtimeError ?? r.fatal, timedOut: r.timedOut });
    setBusy(null);
  };



  const reset = () => {
    if (!files.data) return;
    if (!confirm(t.code.resetConfirm)) return;
    editorRef.current?.setValue(files.data.starter);
    setResult(null);
    setSuite(null);
  };

  const failed = progress?.failedAttempts ?? 0;
  const solved = progress?.status === 'solved';

  const revealSolution = () => {
    if (!solved && failed < ATTEMPTS_BEFORE_SOLUTION && !confirm(t.code.solutionConfirm)) return;
    markSolutionViewed(ct.id);
    setShowSolution(true);
  };

  if (files.error) return <div className="p-8 text-bad">{t.code.loadFailed(files.error)}</div>;

  return (
    <div className="grid grid-cols-1 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(340px,2fr)_3fr]">
      <section className="scroll-thin border-line p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r lg:p-6">
        {header}
        <Markdown compact>{task.statement}</Markdown>
        {files.data && <SupportFiles files={files.data.support} testsMode={testsMode} />}
        <div className="mt-5 space-y-3">
          <HintsPanel taskId={ct.id} hints={task.hints} />
          {task.explanation && (failed > 0 || solved) && <ExplanationPanel text={task.explanation} />}
          {showSolution && files.data ? (
            <div className="card p-4">
              <div className="mb-2 text-sm font-semibold">{testsMode ? t.code.referenceTests : t.code.authorSolution}</div>
              <CodeBlock code={files.data.solution} />
              <p className="mt-2 text-xs text-muted">{t.code.canDiffer}</p>
            </div>
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={revealSolution}>
              {t.code.showSolution} {failed < ATTEMPTS_BEFORE_SOLUTION && !solved && <span className="text-faint">{t.code.after3}</span>}
            </button>
          )}
        </div>
      </section>

      {/* On a phone the statement comes first and the page scrolls; the editor block below gets most of the screen. */}
      <section className="flex h-[88dvh] min-h-[520px] flex-col border-t-2 border-line lg:h-auto lg:min-h-0 lg:border-t-0">
        <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2">
          <span className="hidden font-mono text-xs text-muted sm:inline">{fileName}</span>
          <div className="flex-1" />
          <EditorModeToggle />
          <button className="btn btn-ghost btn-sm" onClick={reset} disabled={!files.data} title={t.code.resetTitle}>
            ↺ <span className="hidden sm:inline">{t.code.reset}</span>
          </button>
          {!testsMode && (
            <button className="btn btn-secondary btn-sm" onClick={doRun} disabled={!files.data || busy !== null} title={t.code.ts.runTitle}>
              {t.code.run}
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={doCheck} disabled={!files.data || busy !== null} title="Ctrl+Enter">
            {busy === 'check' ? t.code.checking : t.code.check}
          </button>
        </div>
        <div className="min-h-[280px] flex-1">
          {files.data ? (
            <CodeEditor
              key={ct.id}
              path={`file:///${ct.id}/${fileName}`}
              language={'typescript'}
              initialValue={initialCode}
              tabSize={2}
              onChange={onChange}
              onSubmit={() => void doCheck()}
              onReady={(handle) => {
                editorRef.current = handle;
              }}
            />
          ) : (
            <div className="p-4 text-sm text-muted">{t.task.loading}</div>
          )}
        </div>
        <div className="flex h-[40%] min-h-[200px] flex-col border-t border-line bg-surface">
          <div className="flex gap-1 border-b border-line px-2">
            {(['results', 'console'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPanel(p)}
                className={`-mb-px border-b-2 px-3 py-1.5 text-xs font-semibold capitalize ${panel === p ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
              >
                {t.code.panels[p]}
                {p === 'console' && consoleOut && consoleOut.logs.length > 0 && <span className="ml-1 text-faint">({consoleOut.logs.length})</span>}
              </button>
            ))}
          </div>
          <div className="scroll-thin flex-1 overflow-y-auto p-3">
            {panel === 'console' && <ConsoleView out={consoleOut} busy={busy === 'run'} />}
            {panel === 'results' && testsMode && (
              <SuiteView result={suite} busy={busy === 'check'} minTests={task.minTests} total={task.mutants.length} onSimilar={onSimilar} next={next} />
            )}
            {panel === 'results' && !testsMode && <ResultsView result={result} busy={busy === 'check'} onSimilar={onSimilar} next={next} />}
          </div>
        </div>
      </section>
    </div>
  );
}

function DiagnosticList({ items }: { items: CompileDiagnostic[] }) {
  const t = useT();
  return (
    <ul className="mt-2 space-y-2">
      {items.map((d, i) => (
        <li key={i} className="rounded-lg bg-sunken px-3 py-2 text-sm">
          <div className="font-mono text-xs text-bad">
            {d.line > 0 && t.web.at(d.line, d.column)}TS{d.code}
          </div>
          <div className="mt-0.5 whitespace-pre-wrap font-mono text-[13px]">{d.message}</div>
          {TS_TIPS[d.code] && <div className="mt-1 text-xs text-muted">💡 {TS_TIPS[d.code]}</div>}
        </li>
      ))}
    </ul>
  );
}

function ResultsView({
  result,
  busy,
  onSimilar,
  next,
}: {
  result: CheckResult | null;
  busy: boolean;
  onSimilar?: () => void;
  next?: { to: string; label: string };
}) {
  const t = useT();
  if (busy) return <div className="text-sm text-muted">{t.code.ts.checking}</div>;
  if (!result) {
    return (
      <div className="text-sm text-muted">
        <Rich text={t.code.ts.idle} />
      </div>
    );
  }
  const passedCount = result.results.filter((r) => r.passed).length;
  return (
    <div className="space-y-3">
      {result.passed ? (
        <Callout tone="ok" title={t.code.allPassed}>
          {t.code.ts.allGreen(result.results.length)}
        </Callout>
      ) : (
        <Callout tone="bad" title={t.code.notPassed}>
          {result.results.length > 0 ? t.code.testsSummary(passedCount, result.results.length) : t.code.fixAndCheck}
        </Callout>
      )}

      {result.fatal && <Callout tone="bad" title={t.code.compilerCrashed}>{result.fatal}</Callout>}
      {result.timedOut && (
        <Callout tone="bad" title={t.code.timeLimit}>
          {t.code.ts.timeLimit}
        </Callout>
      )}
      {result.runtimeError && (
        <Callout tone="bad" title={t.code.codeCrashed}>
          <code className="font-mono">{result.runtimeError}</code>
        </Callout>
      )}

      {result.codeErrors.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-bad">{t.code.ts.codeErrors(result.codeErrors.length)}</div>
          <DiagnosticList items={result.codeErrors} />
        </div>
      )}
      {result.interfaceErrors.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-bad">{t.code.ts.mismatch}</div>
          <p className="text-xs text-muted">
            <Rich text={t.code.ts.mismatchNote} />
          </p>
          <DiagnosticList items={result.interfaceErrors} />
        </div>
      )}
      {result.ruleFailures.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-bad">{t.code.requirements}</div>
          <ul className="mt-1 space-y-1">
            {result.ruleFailures.map((m) => (
              <li key={m} className="rounded-lg bg-sunken px-3 py-2 text-sm">
                ✗ {m}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.results.length > 0 && (
        <ul className="space-y-1.5">
          {result.results.map((r, i) => (
            <li key={i} className={`rounded-lg px-3 py-2 text-sm ${r.passed ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
              <div className="flex gap-2">
                <span className={r.passed ? 'text-ok' : 'text-bad'}>{r.passed ? '✓' : '✗'}</span>
                <span className="min-w-0 flex-1">{r.name}</span>
              </div>
              {!r.passed && r.error && <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap pl-5 font-mono text-[13.5px] text-fg/90">{r.error}</pre>}
              {!r.passed && r.hint && <div className="mt-1 pl-5 text-xs text-muted">💡 {r.hint}</div>}
            </li>
          ))}
        </ul>
      )}

      <NextActions passed={result.passed} onSimilar={onSimilar} next={next} />
    </div>
  );
}

function ConsoleView({ out, busy }: { out: ConsoleOutput | null; busy: boolean }) {
  const t = useT();
  if (busy) return <div className="text-sm text-muted">{t.code.runningShort}</div>;
  if (!out) return <div className="text-sm text-muted">{t.code.ts.consoleIdle}</div>;
  return (
    <div className="space-y-2 font-mono text-[13px]">
      {out.codeErrors.length > 0 && <div className="text-xs text-warn">{t.code.ts.ranWithErrors(out.codeErrors.length)}</div>}
      {out.logs.length === 0 && !out.runtimeError && !out.timedOut && (
        <div className="text-muted">{out.source === 'run' ? t.code.ts.noOutputRun : t.code.noOutput}</div>
      )}
      {out.logs.map((l, i) => (
        <div key={i} className={`whitespace-pre-wrap border-b border-line/60 pb-1 ${LOG_LEVEL_CLASS[l.level] ?? ''}`}>
          {l.text}
        </div>
      ))}
      {out.runtimeError && <div className="text-bad">💥 {out.runtimeError}</div>}
      {out.timedOut && <div className="text-bad">{t.code.ts.stopped}</div>}
    </div>
  );
}

function SupportFiles({ files, testsMode }: { files: Record<string, string>; testsMode: boolean }) {
  const t = useT();
  const entries = Object.entries(files);
  if (entries.length === 0) return null;
  return (
    <div className="mt-4 space-y-2">
      {entries.map(([name, code]) => (
        <Collapsible
          key={name}
          defaultOpen={testsMode && name === 'subject.ts'}
          title={
            <span>
              📄 <span className="font-mono">{name}</span>{' '}
              <span className="font-normal text-muted">{testsMode && name === 'subject.ts' ? t.code.testedFile : t.code.projectFile}</span>
            </span>
          }
        >
          <CodeBlock code={code} />
        </Collapsible>
      ))}
    </div>
  );
}

function SuiteView({
  result,
  busy,
  minTests,
  total,
  onSimilar,
  next,
}: {
  result: (SuiteResult & { fatal?: string; ruleFailures: string[] }) | null;
  busy: boolean;
  minTests?: number;
  total: number;
  onSimilar?: () => void;
  next?: { to: string; label: string };
}) {
  const t = useT();
  if (busy) return <div className="text-sm text-muted">{t.code.runningMutants(total)}</div>;
  if (!result) {
    return (
      <div className="text-sm text-muted">
        <Rich text={t.code.mutantIntro(total)} />
      </div>
    );
  }
  const killed = result.mutants.filter((m) => m.killed).length;
  const greenOnSubject = result.results.length > 0 && result.results.every((r) => r.passed) && !result.runtimeError && !result.timedOut;
  return (
    <div className="space-y-3">
      {result.passed ? (
        <Callout tone="ok" title={t.code.greatTests}>
          {t.code.catchAll(result.results.length, total)}
        </Callout>
      ) : (
        <Callout tone="bad" title={t.code.notPassed}>
          {greenOnSubject ? t.code.catchSome(killed, total) : t.code.firstGreen}
        </Callout>
      )}
      {result.fatal && <Callout tone="bad" title={t.code.compilerCrashed}>{result.fatal}</Callout>}
      {result.timedOut && <Callout tone="bad" title={t.code.timeLimit}>{t.code.ts.testsTimeLimit}</Callout>}
      {result.runtimeError && (
        <Callout tone="bad" title={t.code.testsCrashed}>
          <code className="font-mono">{result.runtimeError}</code>
        </Callout>
      )}
      {result.codeErrors.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-bad">{t.code.ts.testErrors(result.codeErrors.length)}</div>
          <DiagnosticList items={result.codeErrors} />
        </div>
      )}
      {result.ruleFailures.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-bad">{t.code.requirements}</div>
          <ul className="mt-1 space-y-1">
            {result.ruleFailures.map((m) => (
              <li key={m} className="rounded-lg bg-sunken px-3 py-2 text-sm">
                ✗ {m}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.tooFewTests && minTests !== undefined && (
        <Callout tone="bad" title={t.code.writeAtLeast(minTests)}>
          {t.code.ts.onePerBehaviour}
        </Callout>
      )}

      {result.results.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">{t.code.onRealCode}</div>
          <ul className="space-y-1.5">
            {result.results.map((r, i) => (
              <li key={i} className={`rounded-lg px-3 py-2 text-sm ${r.passed ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
                <div className="flex gap-2">
                  <span className={r.passed ? 'text-ok' : 'text-bad'}>{r.passed ? '✓' : '✗'}</span>
                  <span className="min-w-0 flex-1">{r.name}</span>
                </div>
                {!r.passed && r.error && <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap pl-5 font-mono text-[13.5px] text-fg/90">{r.error}</pre>}
                {!r.passed && <div className="mt-1 pl-5 text-xs text-muted">{t.code.wrongExpectation}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.mutants.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">{t.code.bugsCaught(killed, total)}</div>
          <ul className="space-y-1.5">
            {result.mutants.map((m) => (
              <li key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.killed ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
                {m.killed ? (
                  <span>
                    <span className="text-ok">{t.code.caught}</span> {m.description}
                  </span>
                ) : (
                  <span>
                    <span className="text-bad">{t.code.survived}</span> 💡 {m.hint}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <NextActions passed={result.passed} onSimilar={onSimilar} next={next} />
    </div>
  );
}
