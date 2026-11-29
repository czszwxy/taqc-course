import { useEffect, useMemo, useRef, useState } from 'react';
import { CodeEditor, EditorModeToggle, useSimpleEditor, type CodeEditorHandle, type EditorLanguage } from '../../components/CodeEditor';
import type { PlaywrightTask } from '../../content/schema';
import { loadPythonTaskCode, loadTaskCode } from '../../content/loader';
import { useProgress } from '../progress/store';
import { CodeBlock, Markdown } from '../../components/Markdown';
import { Callout } from '../../components/ui';
import { useAsync } from '../../lib/useAsync';
import { Collapsible, ExplanationPanel, HintsPanel, NextActions, PlaygroundLink } from '../tasks/shared';
import type { TaskViewProps } from '../tasks/types';
import type { LabLanguage, LabRunResult, LabTestResult } from '../../../server/lab-types';
import { fetchLabStatus, runInLab } from './client';
import { LabSetupCallout } from '../tasks/LabSetupCallout';
import { IS_STATIC_SITE } from '../../site';
import { gradeLabRun, type PlaywrightGrade } from './grade';
import { useT, type Dict } from '../../i18n';
import { Rich } from '../../i18n/Rich';


/** The reference spec can be revealed after this many failed checks (or earlier with a confirmation). */
const REVEAL_AFTER_FAILS = 3;
const DRAFT_SAVE_DELAY_MS = 400;
const MS_PER_SECOND = 1000;

/** What differs between a TypeScript spec (@playwright/test) and a Python test module (pytest-playwright). */
interface LanguageSetup {
  file: string;
  monacoLanguage: EditorLanguage;
  tabSize: number;
  setupCommand: string;
  gotoExample: string;
}

/** Project styles: 2 spaces in TypeScript, 4 in Python (PEP 8). */
const TS_TAB_SIZE = 2;
const PYTHON_TAB_SIZE = 4;

const LANGUAGE_SETUP: Record<LabLanguage, LanguageSetup> = {
  typescript: {
    file: 'lab.spec.ts',
    monacoLanguage: 'typescript',
    tabSize: TS_TAB_SIZE,
    setupCommand: 'npm run lab:setup',
    gotoExample: "await page.goto('/playground/login')",
  },
  python: {
    file: 'test_lab.py',
    monacoLanguage: 'python',
    tabSize: PYTHON_TAB_SIZE,
    setupCommand: 'npm run lab:python-setup',
    gotoExample: 'page.goto("/playground/login")',
  },
};


interface Outcome {
  kind: 'run' | 'check';
  run: LabRunResult;
  grade: PlaywrightGrade | null;
}

const STATUS_ICON: Record<LabTestResult['status'], string> = {
  passed: '✓',
  failed: '✗',
  timedOut: '⏱',
  skipped: '–',
  interrupted: '✗',
};


function seconds(ms: number, t: Dict): string {
  return t.playwright.seconds((ms / MS_PER_SECOND).toFixed(1));
}

export default function PlaywrightTaskView({ ct, header, onSimilar, next }: TaskViewProps) {
  const task = ct.task as PlaywrightTask;
  const language = task.language;
  const setup = LANGUAGE_SETUP[language];
  const files = useAsync(() => (language === 'python' ? loadPythonTaskCode(ct.id) : loadTaskCode(ct.id)), [ct.id, language]);
  const [statusKey, setStatusKey] = useState(0);
  const labStatus = useAsync(() => fetchLabStatus(language), [statusKey, language]);
  const progress = useProgress((s) => s.tasks[ct.id]);
  const recordAttempt = useProgress((s) => s.recordAttempt);
  const saveDraft = useProgress((s) => s.saveDraft);
  const markSolutionViewed = useProgress((s) => s.markSolutionViewed);

  const codeRef = useRef('');
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const [busy, setBusy] = useState<null | 'run' | 'check'>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const t = useT();

  // The @playwright/test types are only for the full editor; loading them lazily keeps phones light.
  const simpleEditor = useSimpleEditor();
  useEffect(() => {
    if (language !== 'typescript' || simpleEditor) return;
    const addTypes = async (): Promise<void> => {
      const { addPlaywrightTypes } = await import('./monaco-types');
      addPlaywrightTypes();
    };
    void addTypes();
  }, [language, simpleEditor]);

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

  const execute = async (kind: 'run' | 'check') => {
    if (!files.data || busy) return;
    setBusy(kind);
    saveDraft(ct.id, codeRef.current);
    const code = codeRef.current;
    const bugs = kind === 'check' ? task.mutants.map((m) => m.id) : [];
    const run = await runInLab(code, bugs, language);
    const grade = run.ok ? gradeLabRun(task, code, run) : null;
    setOutcome({ kind, run, grade });
    setBusy(null);
    if (kind === 'check' && run.ok && grade) recordAttempt(ct.id, grade.passed);
    if (!run.ok && run.reason === 'setup') setStatusKey((k) => k + 1);
  };



  const reset = () => {
    if (!files.data) return;
    if (!confirm(t.code.resetConfirm)) return;
    editorRef.current?.setValue(files.data.starter);
    setOutcome(null);
  };

  const failed = progress?.failedAttempts ?? 0;
  const solved = progress?.status === 'solved';

  const revealSolution = () => {
    if (!solved && failed < REVEAL_AFTER_FAILS && !confirm(t.playwright.referenceConfirm)) return;
    markSolutionViewed(ct.id);
    setShowSolution(true);
  };

  if (files.error) return <div className="p-8 text-bad">{t.code.loadFailed(files.error)}</div>;

  return (
    <div className="grid grid-cols-1 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(340px,2fr)_3fr]">
      <section className="scroll-thin border-line p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r lg:p-6">
        {header}
        <Markdown compact>{task.statement}</Markdown>
        <PlaygroundLink id={task.playground} />
        <div className="mt-5 space-y-3">
          {labStatus.data && !labStatus.data.ready && (
            <LabSetupCallout status={labStatus.data} lab="playwright" command={setup.setupCommand} onRecheck={() => setStatusKey((k) => k + 1)} />
          )}
          <HintsPanel taskId={ct.id} hints={task.hints} />
          {task.explanation && (failed > 0 || solved) && <ExplanationPanel text={task.explanation} />}
          {showSolution && files.data ? (
            <div className="card p-4">
              <div className="mb-2 text-sm font-semibold">{t.code.referenceTests}</div>
              <CodeBlock code={files.data.solution} />
              <p className="mt-2 text-xs text-muted">{t.playwright.canDiffer}</p>
            </div>
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={revealSolution}>
              {t.playwright.showReference} {failed < REVEAL_AFTER_FAILS && !solved && <span className="text-faint">{t.code.after3}</span>}
            </button>
          )}
          <Collapsible title={t.playwright.howChecked}>
            <p className="text-sm text-muted">
              <Rich text={t.playwright.howText(language === 'python', task.mutants.length)} />
            </p>
            <p className="mt-2 text-sm text-muted">
              <Rich text={t.playwright.relativeUrls(setup.gotoExample)} />
            </p>
          </Collapsible>
        </div>
      </section>

      {/* On a phone the statement comes first and the page scrolls; the editor block below gets most of the screen. */}
      <section className="flex h-[88dvh] min-h-[520px] flex-col border-t-2 border-line lg:h-auto lg:min-h-0 lg:border-t-0">
        <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2">
          <span className="hidden font-mono text-xs text-muted sm:inline">{setup.file}</span>
          <div className="flex-1" />
          <EditorModeToggle />
          <button className="btn btn-ghost btn-sm" onClick={reset} disabled={!files.data || busy !== null} title={t.code.resetTitle}>
            ↺ <span className="hidden sm:inline">{t.code.reset}</span>
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => void execute('run')} disabled={!files.data || busy !== null || IS_STATIC_SITE} title={t.playwright.runTitle}>
            {busy === 'run' ? t.code.running : t.code.run}
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => void execute('check')} disabled={!files.data || busy !== null || IS_STATIC_SITE} title="Ctrl+Enter">
            {busy === 'check' ? t.code.checking : t.code.check}
          </button>
        </div>
        <div className="min-h-[280px] flex-1">
          {files.data ? (
            <CodeEditor
              key={ct.id}
              path={`file:///${ct.id}/${setup.file}`}
              language={setup.monacoLanguage}
              initialValue={initialCode}
              tabSize={setup.tabSize}
              onChange={onChange}
              onSubmit={() => void execute('check')}
              onReady={(handle) => {
                editorRef.current = handle;
              }}
            />
          ) : (
            <div className="p-4 text-sm text-muted">{t.task.loading}</div>
          )}
        </div>
        <div className="flex h-[42%] min-h-[220px] flex-col border-t border-line bg-surface">
          <div className="border-b border-line px-3 py-1.5 text-xs font-semibold text-muted">{t.playwright.results}</div>
          <div className="scroll-thin flex-1 overflow-y-auto p-3">
            <ResultsPanel task={task} setupCommand={setup.setupCommand} busy={busy} outcome={outcome} onSimilar={onSimilar} next={next} />
          </div>
        </div>
      </section>
    </div>
  );
}

function ResultsPanel({
  task,
  setupCommand,
  busy,
  outcome,
  onSimilar,
  next,
}: {
  task: PlaywrightTask;
  setupCommand: string;
  busy: null | 'run' | 'check';
  outcome: Outcome | null;
  onSimilar?: () => void;
  next?: { to: string; label: string };
}) {
  const t = useT();
  if (busy === 'run') return <div className="text-sm text-muted">{t.playwright.runningRun}</div>;
  if (busy === 'check') return <div className="text-sm text-muted">{t.playwright.runningCheck(task.mutants.length)}</div>;
  if (!outcome) {
    return (
      <div className="text-sm text-muted">
        <Rich text={t.playwright.idle} />
      </div>
    );
  }
  const { run, grade, kind } = outcome;
  if (!run.ok) {
    return (
      <Callout tone={run.reason === 'busy' ? 'warn' : 'bad'} title={run.reason === 'setup' ? t.playwright.notInstalled : t.playwright.notCompleted}>
        <pre className="whitespace-pre-wrap font-mono text-[13px]">{run.message}</pre>
        {run.reason === 'setup' && <CodeBlock code={setupCommand} />}
      </Callout>
    );
  }
  if (!grade) return null;
  return (
    <div className="space-y-3">
      <Summary task={task} grade={grade} kind={kind} durationMs={run.durationMs} />
      {grade.errors.length > 0 && (
        <Callout tone="bad" title={t.playwright.couldNotRun}>
          {grade.errors.map((e) => (
            <pre key={e} className="mt-1 whitespace-pre-wrap font-mono text-[13px]">
              {e}
            </pre>
          ))}
        </Callout>
      )}
      {kind === 'check' && grade.ruleFailures.length > 0 && (
        <div>
          <div className="text-sm font-semibold text-bad">{t.code.requirements}</div>
          <ul className="mt-1 space-y-1">
            {grade.ruleFailures.map((m) => (
              <li key={m} className="rounded-lg bg-sunken px-3 py-2 text-sm">
                ✗ <Markdown compact className="inline [&_p]:inline">{m}</Markdown>
              </li>
            ))}
          </ul>
        </div>
      )}
      {kind === 'check' && grade.tooFewTests && task.minTests !== undefined && (
        <Callout tone="bad" title={t.code.writeAtLeast(task.minTests)}>
          {task.language === 'python' ? t.playwright.onePerBehaviourPy : t.playwright.onePerBehaviourTs}
        </Callout>
      )}
      <TestList tests={grade.correct} />
      {kind === 'check' && grade.greenOnCorrect && grade.mutants.length > 0 && <MutantList grade={grade} />}
      {kind === 'check' && <NextActions passed={grade.passed} onSimilar={onSimilar} next={next} />}
    </div>
  );
}

function Summary({ task, grade, kind, durationMs }: { task: PlaywrightTask; grade: PlaywrightGrade; kind: 'run' | 'check'; durationMs: number }) {
  const t = useT();
  const caughtCount = grade.mutants.filter((m) => m.caught).length;
  if (kind === 'run') {
    return (
      <Callout tone={grade.greenOnCorrect ? 'ok' : 'bad'} title={grade.greenOnCorrect ? t.playwright.green : t.playwright.notGreen}>
        {grade.greenOnCorrect ? t.playwright.greenText(grade.correct.length, seconds(durationMs, t)) : t.playwright.notGreenText}
      </Callout>
    );
  }
  if (grade.passed) {
    return (
      <Callout tone="ok" title={t.code.greatTests}>
        {t.playwright.greatText(task.mutants.length)}
      </Callout>
    );
  }
  return (
    <Callout tone="bad" title={t.code.notPassed}>
      {notPassedText(grade, caughtCount, t)}
    </Callout>
  );
}

function notPassedText(grade: PlaywrightGrade, caughtCount: number, t: Dict): string {
  if (!grade.greenOnCorrect) return t.playwright.firstGreen;
  if (grade.mutants.length === 0) return t.playwright.rulesLeft;
  return t.playwright.catchSome(caughtCount, grade.mutants.length);
}

function TestList({ tests }: { tests: LabTestResult[] }) {
  const t = useT();
  if (tests.length === 0) return null;
  return (
    <div>
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">{t.playwright.onCorrect}</div>
      <ul className="space-y-1.5">
        {tests.map((test) => (
          <li key={test.title} className={`rounded-lg px-3 py-2 text-sm ${test.status === 'passed' ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
            <div className="flex gap-2">
              <span className={test.status === 'passed' ? 'text-ok' : 'text-bad'}>{STATUS_ICON[test.status]}</span>
              <span className="min-w-0 flex-1">{test.title}</span>
              <span className="text-xs text-faint">{seconds(test.durationMs, t)}</span>
            </div>
            {test.error && <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap pl-5 font-mono text-[13px] text-fg/90">{test.error}</pre>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MutantList({ grade }: { grade: PlaywrightGrade }) {
  const t = useT();
  return (
    <div>
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">
        {t.playwright.bugsCaught(grade.mutants.filter((m) => m.caught).length, grade.mutants.length)}
      </div>
      <ul className="space-y-1.5">
        {grade.mutants.map((m) => (
          <li key={m.id} className={`rounded-lg px-3 py-2 text-sm ${m.caught ? 'bg-ok-soft' : 'bg-warn-soft'}`}>
            <span className={m.caught ? 'text-ok' : 'text-warn'}>{m.caught ? t.playwright.caught : t.playwright.notCaught}</span>
            <Markdown compact className="inline [&_p]:inline">
              {m.caught ? m.description : m.hint}
            </Markdown>
          </li>
        ))}
      </ul>
    </div>
  );
}
