import { useEffect, useMemo, useRef, useState } from 'react';
import { CodeEditor, EditorModeToggle, type CodeEditorHandle } from '../../components/CodeEditor';
import type { PythonTask } from '../../content/schema';
import { loadPythonTaskCode } from '../../content/loader';
import { useProgress } from '../progress/store';
import {
  checkPythonSolution,
  checkPythonTests,
  runPythonProgram,
  warmUpPython,
  type PythonCheckResult,
  type PythonTaskLayout,
  type PythonSuiteResult,
} from '../../runner/python-client';
import type { PythonRunResult, PythonTestCase } from '../../runner/python-protocol';
import { CodeBlock, Markdown } from '../../components/Markdown';
import { Callout } from '../../components/ui';
import { useAsync } from '../../lib/useAsync';
import { Collapsible, ExplanationPanel, HintsPanel, NextActions } from '../tasks/shared';
import { LabSetupCallout } from '../tasks/LabSetupCallout';
import { fetchPythonLabStatus } from '../../runner/python-lab-client';
import { PYTHON_RUN_TIMEOUT_MS } from '../../runner/python-client';
import { IS_STATIC_SITE } from '../../site';
import { LAB_PYTHON_RUN_TIMEOUT_MS, LAB_PYTHON_TEST_TIMEOUT_MS } from '../../../server/lab-types';
import type { TaskViewProps } from '../tasks/types';
import { useT } from '../../i18n';
import { TextIcon } from '../../components/icons';
import { Rich } from '../../i18n/Rich';

type Panel = 'results' | 'console';
type NextTarget = TaskViewProps['next'];

const DRAFT_SAVE_DELAY_MS = 400;
const ATTEMPTS_BEFORE_SOLUTION = 3;
const PYTHON_TAB_SIZE = 4;
const MS_PER_SECOND = 1000;
const LAB_SETUP_COMMAND = 'npm run lab:python-setup';

/** Where the code runs and how long a run may take — the texts of the results panel follow it. */
interface RuntimeInfo {
  lab: boolean;
  /** Run executes a standalone program; a file inside a project (shop/views.py, a template) has nothing to run on its own. */
  runnable: boolean;
  checkSeconds: number;
  runSeconds: number;
}

function runtimeInfo(task: PythonTask): RuntimeInfo {
  const lab = task.runtime === 'lab';
  return {
    lab,
    runnable: task.mode !== 'tests' && (task.file ?? 'solution.py') === 'solution.py',
    checkSeconds: (lab ? LAB_PYTHON_TEST_TIMEOUT_MS : PYTHON_RUN_TIMEOUT_MS) / MS_PER_SECOND,
    runSeconds: (lab ? LAB_PYTHON_RUN_TIMEOUT_MS : PYTHON_RUN_TIMEOUT_MS) / MS_PER_SECOND,
  };
}

interface ConsoleOutput {
  source: 'run' | 'check';
  run: PythonRunResult;
}

/** Python code task (python-client.ts runs it in a Pyodide worker). */
export default function PythonTaskView({ ct, header, onSimilar, next }: TaskViewProps) {
  const task = ct.task as PythonTask;
  const files = useAsync(() => loadPythonTaskCode(ct.id), [ct.id]);
  const progress = useProgress((s) => s.tasks[ct.id]);
  const recordAttempt = useProgress((s) => s.recordAttempt);
  const saveDraft = useProgress((s) => s.saveDraft);
  const markSolutionViewed = useProgress((s) => s.markSolutionViewed);

  const testsMode = task.mode === 'tests';
  const runtime = runtimeInfo(task);
  const [statusKey, setStatusKey] = useState(0);
  const labStatus = useAsync(() => (runtime.lab ? fetchPythonLabStatus() : Promise.resolve(null)), [runtime.lab, statusKey]);
  const blocked = runtime.lab && IS_STATIC_SITE;
  const fileName = task.file ?? (testsMode ? 'tests.py' : 'solution.py');
  const layout: PythonTaskLayout = { runtime: task.runtime, file: task.file, subject: task.subject };
  const codeRef = useRef('');
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const [busy, setBusy] = useState<null | 'check' | 'run'>(null);
  const [result, setResult] = useState<PythonCheckResult | null>(null);
  const [suite, setSuite] = useState<PythonSuiteResult | null>(null);
  const [consoleOut, setConsoleOut] = useState<ConsoleOutput | null>(null);
  const [panel, setPanel] = useState<Panel>('results');
  const [showSolution, setShowSolution] = useState(false);
  const t = useT();

  useEffect(() => {
    if (!runtime.lab) warmUpPython();
  }, [runtime.lab]);

  const initialCode = useMemo(() => {
    if (!files.data) return '';
    const draft = useProgress.getState().drafts[ct.id];
    return typeof draft === 'string' ? draft : files.data.starter;
  }, [files.data, ct.id]);

  useEffect(() => {
    codeRef.current = initialCode;
  }, [initialCode]);

  const onChange = (value?: string) => {
    codeRef.current = value ?? '';
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveDraft(ct.id, codeRef.current), DRAFT_SAVE_DELAY_MS);
  };

  const doCheck = async () => {
    if (!files.data || busy) return;
    setBusy('check');
    setPanel('results');
    saveDraft(ct.id, codeRef.current);
    if (testsMode) {
      const r = await checkPythonTests(codeRef.current, files.data.support, files.data.mutants, task.mutants, task.minTests, task.codeRules, layout);
      setSuite(r);
      setConsoleOut({ source: 'check', run: r });
      if (!r.unavailable) recordAttempt(ct.id, r.passed);
    } else {
      const r = await checkPythonSolution(codeRef.current, files.data.tests, files.data.support, task.codeRules, layout);
      setResult(r);
      setConsoleOut({ source: 'check', run: r });
      if (!r.unavailable) recordAttempt(ct.id, r.passed);
    }
    setBusy(null);
  };

  const doRun = async () => {
    if (busy) return;
    setBusy('run');
    setPanel('console');
    const run = await runPythonProgram(codeRef.current, files.data?.support ?? {}, layout);
    setConsoleOut({ source: 'run', run });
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
    const early = !solved && failed < ATTEMPTS_BEFORE_SOLUTION;
    if (early && !confirm(t.code.solutionConfirm)) return;
    markSolutionViewed(ct.id);
    setShowSolution(true);
  };

  if (files.error) return <div className="p-8 text-bad">{t.code.loadFailed(files.error)}</div>;

  return (
    <div className="grid grid-cols-1 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(340px,2fr)_3fr]">
      <section className="scroll-thin border-line p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r lg:p-6">
        {header}
        <Markdown compact>{task.statement}</Markdown>
        {files.data && <SupportFiles files={files.data.support} subject={testsMode ? task.subject : null} />}
        <div className="mt-5 space-y-3">
          {labStatus.data && !labStatus.data.ready && (
            <LabSetupCallout status={labStatus.data} lab="python" command={LAB_SETUP_COMMAND} onRecheck={() => setStatusKey((k) => k + 1)} />
          )}
          <HintsPanel taskId={ct.id} hints={task.hints} />
          {task.explanation && (failed > 0 || solved) && <ExplanationPanel text={task.explanation} />}
          {showSolution && files.data ? (
            <div className="card p-4">
              <div className="mb-2 text-sm font-bold">{testsMode ? t.code.referenceTests : t.code.authorSolution}</div>
              <CodeBlock code={files.data.solution} lang={editorLanguage(fileName)} />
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
          <span className="hidden min-w-0 truncate font-mono text-xs text-muted sm:inline" title={fileName}>
            {fileName}
          </span>
          {runtime.lab && (
            <span className="hidden shrink-0 whitespace-nowrap text-xs text-faint md:inline" title={t.code.python.labBadgeTitle}>
              {t.code.python.labBadge}
            </span>
          )}
          <div className="flex-1" />
          <EditorModeToggle />
          <button className="btn btn-ghost btn-sm" onClick={reset} disabled={!files.data} title={t.code.resetTitle}>
            ↺ <span className="hidden sm:inline">{t.code.reset}</span>
          </button>
          {runtime.runnable && (
            <button className="btn btn-secondary btn-sm" onClick={doRun} disabled={!files.data || busy !== null || blocked} title={t.code.python.runTitle}>
              {t.code.run}
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={doCheck} disabled={!files.data || busy !== null || blocked} title="Ctrl+Enter">
            {busy === 'check' ? t.code.checking : t.code.check}
          </button>
        </div>
        <div className="min-h-[280px] flex-1">
          {files.data ? (
            <CodeEditor
              key={ct.id}
              path={`file:///${ct.id}/${fileName}`}
              language={editorLanguage(fileName)}
              initialValue={initialCode}
              tabSize={PYTHON_TAB_SIZE}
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
                className={`-mb-px border-b-2 px-3 py-1.5 text-xs font-bold capitalize ${panel === p ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
              >
                {t.code.panels[p]}
              </button>
            ))}
          </div>
          <div className="scroll-thin flex-1 overflow-y-auto p-3">
            <PanelContent
              panel={panel}
              testsMode={testsMode}
              busy={busy}
              result={result}
              suite={suite}
              consoleOut={consoleOut}
              totalMutants={task.mutants.length}
              runtime={runtime}
              minTests={task.minTests}
              onSimilar={onSimilar}
              next={next}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

interface PanelProps {
  panel: Panel;
  testsMode: boolean;
  busy: null | 'check' | 'run';
  result: PythonCheckResult | null;
  suite: PythonSuiteResult | null;
  consoleOut: ConsoleOutput | null;
  totalMutants: number;
  runtime: RuntimeInfo;
  minTests?: number;
  onSimilar?: () => void;
  next: NextTarget;
}

function PanelContent(props: PanelProps) {
  if (props.panel === 'console') return <ConsoleView out={props.consoleOut} busy={props.busy === 'run'} runtime={props.runtime} />;
  if (props.testsMode) {
    return (
      <SuiteView
        result={props.suite}
        busy={props.busy === 'check'}
        total={props.totalMutants}
        minTests={props.minTests}
        runtime={props.runtime}
        onSimilar={props.onSimilar}
        next={props.next}
      />
    );
  }
  return <ResultsView result={props.result} busy={props.busy === 'check'} runtime={props.runtime} onSimilar={props.onSimilar} next={props.next} />;
}

function RunProblems({ run, label, seconds }: { run: PythonRunResult; label: string; seconds: number }) {
  const t = useT();
  return (
    <>
      {run.unavailable && (
        <Callout tone="warn" title={t.code.python.couldNotRun}>
          <p className="text-sm">{run.unavailable}</p>
        </Callout>
      )}
      {run.timedOut && (
        <Callout tone="bad" title={t.code.timeLimit}>
          <Rich text={t.code.python.timeLimit(seconds)} />
        </Callout>
      )}
      {run.error && (
        <Callout tone="bad" title={label}>
          <pre className="whitespace-pre-wrap font-mono text-[13px]">{run.error}</pre>
        </Callout>
      )}
    </>
  );
}

function RuleFailures({ items }: { items: string[] }) {
  const t = useT();
  if (items.length === 0) return null;
  return (
    <div>
      <div className="text-sm font-bold text-bad">{t.code.requirements}</div>
      <ul className="mt-1 space-y-1">
        {items.map((m) => (
          <li key={m} className="rounded-lg bg-sunken px-3 py-2 text-sm">
            ✗ {m}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TestList({ tests, wrongExpectation }: { tests: PythonTestCase[]; wrongExpectation?: boolean }) {
  const t = useT();
  return (
    <ul className="space-y-1.5">
      {tests.map((test) => (
        <li key={test.name} className={`rounded-lg px-3 py-2 text-sm ${test.passed ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
          <div className="flex gap-2">
            <span className={test.passed ? 'text-ok' : 'text-bad'}>{test.passed ? '✓' : '✗'}</span>
            <span className="min-w-0 flex-1 font-mono text-[13px]">{test.name}</span>
          </div>
          {!test.passed && test.error && <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap pl-5 font-mono text-[13px] text-fg/90">{test.error}</pre>}
          {!test.passed && test.hint && !wrongExpectation && <div className="mt-1 pl-5 text-xs text-muted"><TextIcon name="hint" />{test.hint}</div>}
          {!test.passed && wrongExpectation && (
            <div className="mt-1 pl-5 text-xs text-muted">{t.code.wrongExpectation}</div>
          )}
        </li>
      ))}
    </ul>
  );
}

interface ResultsViewProps {
  result: PythonCheckResult | null;
  busy: boolean;
  runtime: RuntimeInfo;
  onSimilar?: () => void;
  next: NextTarget;
}

function ResultsView({ result, busy, runtime, onSimilar, next }: ResultsViewProps) {
  const t = useT();
  if (busy) return <div className="text-sm text-muted">{runtime.lab ? t.code.python.checkingLab : t.code.python.checkingBrowser}</div>;
  if (!result) {
    return (
      <div className="text-sm text-muted">
        <Rich text={t.code.python.idle} />
        {runtime.runnable && <Rich text={t.code.python.idleRun} />}
      </div>
    );
  }
  if (result.unavailable) return <RunProblems run={result} label="" seconds={runtime.checkSeconds} />;
  const passedCount = result.tests.filter((test) => test.passed).length;
  const summary = result.tests.length > 0 ? t.code.testsSummary(passedCount, result.tests.length) : t.code.fixAndCheck;
  return (
    <div className="space-y-3">
      {result.passed ? (
        <Callout tone="ok" title={t.code.allPassed}>
          {t.code.allGreen(result.tests.length)}
        </Callout>
      ) : (
        <Callout tone="bad" title={t.code.notPassed}>
          {summary}
        </Callout>
      )}
      <RunProblems run={result} label={t.code.python.codeNotLoaded} seconds={runtime.checkSeconds} />
      <RuleFailures items={result.ruleFailures} />
      {result.tests.length > 0 && <TestList tests={result.tests} />}
      <NextActions passed={result.passed} onSimilar={onSimilar} next={next} />
    </div>
  );
}

function SuiteView({
  result,
  busy,
  total,
  minTests,
  runtime,
  onSimilar,
  next,
}: {
  result: PythonSuiteResult | null;
  busy: boolean;
  total: number;
  minTests?: number;
  runtime: RuntimeInfo;
  onSimilar?: () => void;
  next: NextTarget;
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
  if (result.unavailable) return <RunProblems run={result} label="" seconds={runtime.checkSeconds} />;
  const killed = result.mutants.filter((m) => m.killed).length;
  const green = !result.error && !result.timedOut && result.tests.length > 0 && result.tests.every((test) => test.passed);
  const summary = green ? t.code.catchSome(killed, total) : t.code.firstGreen;
  return (
    <div className="space-y-3">
      {result.passed ? (
        <Callout tone="ok" title={t.code.greatTests}>
          {t.code.catchAll(result.tests.length, total)}
        </Callout>
      ) : (
        <Callout tone="bad" title={t.code.notPassed}>
          {summary}
        </Callout>
      )}
      <RunProblems run={result} label={t.code.python.testsNotLoaded} seconds={runtime.checkSeconds} />
      <RuleFailures items={result.ruleFailures} />
      {result.tooFewTests && minTests !== undefined && (
        <Callout tone="bad" title={t.code.writeAtLeast(minTests)}>
          {t.code.python.onePerBehaviour}
        </Callout>
      )}
      {result.tests.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-faint">{t.code.onRealCode}</div>
          <TestList tests={result.tests} wrongExpectation />
        </div>
      )}
      {result.mutants.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-faint">{t.code.bugsCaught(killed, total)}</div>
          <ul className="space-y-1.5">
            {result.mutants.map((m) => (
              <li key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.killed ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
                {m.killed ? (
                  <span>
                    <span className="text-ok">{t.code.caught}</span> {m.description}
                  </span>
                ) : (
                  <span>
                    <span className="text-bad">{t.code.survived}</span> <TextIcon name="hint" />{m.hint}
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

function ConsoleView({ out, busy, runtime }: { out: ConsoleOutput | null; busy: boolean; runtime: RuntimeInfo }) {
  const t = useT();
  if (busy) return <div className="text-sm text-muted">{runtime.lab ? t.code.python.runningLab : t.code.python.runningBrowser}</div>;
  if (!out) return <div className="text-sm text-muted">{t.code.python.consoleIdle}</div>;
  const empty = out.run.stdout === '' && !out.run.error && !out.run.timedOut && !out.run.unavailable;
  return (
    <div className="space-y-2 font-mono text-[13px]">
      {empty && <div className="text-muted">{out.source === 'run' ? t.code.python.noOutputRun : t.code.noOutput}</div>}
      {out.run.stdout && <pre className="whitespace-pre-wrap">{out.run.stdout}</pre>}
      {out.run.error && <pre className="whitespace-pre-wrap text-bad">{out.run.error}</pre>}
      {out.run.unavailable && <div className="text-bad">{out.run.unavailable}</div>}
      {out.run.timedOut && <div className="text-bad">{t.code.python.stopped(out.source === 'run' ? runtime.runSeconds : runtime.checkSeconds)}</div>}
    </div>
  );
}

/** Monaco / highlight language of a task file: templates are HTML, everything else Python. */
function editorLanguage(file: string): 'python' | 'html' {
  return file.endsWith('.html') ? 'html' : 'python';
}

function SupportFiles({ files, subject }: { files: Record<string, string>; subject: string | null }) {
  // Empty files (a package's __init__.py) only make the list longer.
  const t = useT();
  const entries = Object.entries(files).filter(([, code]) => code.trim() !== '');
  if (entries.length === 0) return null;
  return (
    <div className="mt-4 space-y-2">
      {entries.map(([name, code]) => {
        const isSubject = name === subject;
        return (
          <Collapsible
            key={name}
            defaultOpen={isSubject}
            title={
              <span>
                <TextIcon name="article" /><span className="font-mono">{name}</span>{' '}
                <span className="font-normal text-muted">{isSubject ? t.code.testedFile : t.code.projectFile}</span>
              </span>
            }
          >
            <CodeBlock code={code} lang={editorLanguage(name)} />
          </Collapsible>
        );
      })}
    </div>
  );
}
