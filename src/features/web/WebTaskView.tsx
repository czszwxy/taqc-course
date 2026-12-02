import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { CodeEditor, EditorModeToggle, type CodeEditorHandle, type EditorLanguage } from '../../components/CodeEditor';
import { WEB_FILES, type WebFile, type WebTask, type WebVisit } from '../../content/schema';
import { loadWebTaskFiles, type WebTaskFiles } from '../../content/loader';
import { useProgress } from '../progress/store';
import { CodeBlock, Markdown } from '../../components/Markdown';
import { Callout } from '../../components/ui';
import { useAsync } from '../../lib/useAsync';
import { Collapsible, ExplanationPanel, HintsPanel, NextActions } from '../tasks/shared';
import { DiagnosticList } from '../tasks/DiagnosticList';
import { buildPage, buildScriptPage, includesMainScript, linksStylesheet, scriptFileOf } from '../../runner/web-page';
import { checkWebTask, type WebCheckResult } from '../../runner/web';
import { compilePageScript, warmUpCompiler } from '../../runner/client';
import { PAGE_RUNTIME, checkScriptWebTask } from '../../runner/dom/frame-check';
import { isPageMessage, type FromPage, type PageLog, type PageNote } from '../../runner/dom/protocol';
import type { TestResult } from '../../runner/harness';
import type { TaskViewProps } from '../tasks/types';
import { tr, useT } from '../../i18n';
import { Rich } from '../../i18n/Rich';

type Panel = 'preview' | 'console' | 'checks';
type Files = Partial<Record<WebFile, string>>;

const DRAFT_SAVE_DELAY_MS = 400;
/** The preview follows the code after a short pause in typing. */
const PREVIEW_DELAY_MS = 300;
const ATTEMPTS_BEFORE_SOLUTION = 3;
const WEB_TAB_SIZE = 2;
/** Console lines kept for the preview (the oldest drop out first). */
const MAX_CONSOLE_LINES = 200;

const LANGUAGE_OF: Record<WebFile, EditorLanguage> = { 'index.html': 'html', 'styles.css': 'css', 'main.ts': 'typescript', 'main.tsx': 'typescript' };
const ICON_OF: Record<WebFile, string> = { 'index.html': '📄', 'styles.css': '🎨', 'main.ts': '⚙️', 'main.tsx': '⚛️' };

/** A typical phone and tablet viewport width (CSS pixels). */
const PHONE_WIDTH = 375;
const TABLET_WIDTH = 768;

/** Preview widths: a phone, a tablet, or the whole panel. */
const PREVIEW_WIDTHS = [
  { id: 'phone', label: `📱 ${PHONE_WIDTH}`, width: PHONE_WIDTH },
  { id: 'tablet', label: `▭ ${TABLET_WIDTH}`, width: TABLET_WIDTH },
  { id: 'full', label: '🖥️ Full', width: null },
] as const;
type PreviewWidth = (typeof PREVIEW_WIDTHS)[number]['id'];

/** A line of the preview's console: the page's own output, its errors, or a note from the app. */
interface ConsoleLine {
  id: number;
  level: PageLog['level'] | 'system';
  text: string;
}

const CONSOLE_CLASS: Record<ConsoleLine['level'], string> = {
  log: 'text-fg',
  info: 'text-fg',
  warn: 'text-warn',
  error: 'text-bad',
  system: 'text-faint italic',
};

/** The learner's saved files, or null when the draft is missing or not in the web-task shape. */
function savedFiles(draft: unknown, starter: Files): Files | null {
  if (typeof draft !== 'object' || draft === null) return null;
  const record = draft as Record<string, unknown>;
  const names = Object.keys(starter) as WebFile[];
  if (!names.every((name) => typeof record[name] === 'string')) return null;
  return Object.fromEntries(names.map((name) => [name, record[name] as string]));
}

/** Check of a page with main.ts / main.tsx: compile the script, then run the checks inside the sandboxed page. */
async function checkScriptTask(task: WebTask, learner: Files, data: WebTaskFiles): Promise<WebCheckResult> {
  const file = scriptFileOf({ ...data.support, ...learner }) ?? 'main.ts';
  const compiled = await compilePageScript(learner[file] ?? data.support[file] ?? '', file);
  return checkScriptWebTask(learner, data.support, data.tests, task.viewport, task.codeRules, compiled, task.visits);
}

/** Web page task: the learner writes HTML / CSS (and a TypeScript script), sees the page, and Check runs the hidden checks. */
export default function WebTaskView({ ct, header, onSimilar, next }: TaskViewProps): ReactElement {
  const task = ct.task as WebTask;
  const files = useAsync(() => loadWebTaskFiles(ct.id), [ct.id]);
  const progress = useProgress((s) => s.tasks[ct.id]);
  const recordAttempt = useProgress((s) => s.recordAttempt);
  const saveDraft = useProgress((s) => s.saveDraft);
  const markSolutionViewed = useProgress((s) => s.markSolutionViewed);

  const learnerNames = useMemo(() => WEB_FILES.filter((name) => files.data?.starter[name] !== undefined), [files.data]);
  const scripted = files.data !== undefined && scriptFileOf({ ...files.data.support, ...files.data.starter }) !== undefined;
  const [activeFile, setActiveFile] = useState<WebFile | null>(null);
  const current = activeFile ?? learnerNames[0] ?? 'index.html';
  const codeRef = useRef<Files>({});
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const previewTimer = useRef<number | undefined>(undefined);
  const [previewFiles, setPreviewFiles] = useState<Files>({});
  const [panel, setPanel] = useState<Panel>('preview');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<WebCheckResult | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [consoleLines, setConsoleLines] = useState<ConsoleLine[]>([]);
  const t = useT();
  const lineId = useRef(0);

  const initialFiles = useMemo((): Files => {
    if (!files.data) return {};
    return savedFiles(useProgress.getState().drafts[ct.id], files.data.starter) ?? files.data.starter;
  }, [files.data, ct.id]);

  useEffect(() => {
    codeRef.current = { ...initialFiles };
    setPreviewFiles({ ...initialFiles });
  }, [initialFiles]);

  // One object per code change: a scripted preview reloads the page whenever this object changes.
  const pageFiles = useMemo((): Files => ({ ...files.data?.support, ...previewFiles }), [files.data, previewFiles]);

  useEffect(() => {
    if (scripted) warmUpCompiler();
  }, [scripted]);

  const addConsoleLine = (level: ConsoleLine['level'], text: string): void => {
    lineId.current += 1;
    const line = { id: lineId.current, level, text };
    setConsoleLines((lines) => [...lines, line].slice(-MAX_CONSOLE_LINES));
  };

  const onChange = (value: string): void => {
    codeRef.current = { ...codeRef.current, [current]: value };
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveDraft(ct.id, codeRef.current), DRAFT_SAVE_DELAY_MS);
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => setPreviewFiles({ ...codeRef.current }), PREVIEW_DELAY_MS);
  };

  const doCheck = async (): Promise<void> => {
    if (!files.data || busy) return;
    setBusy(true);
    setPanel('checks');
    saveDraft(ct.id, codeRef.current);
    try {
      const r = scripted
        ? await checkScriptTask(task, codeRef.current, files.data)
        : await checkWebTask(codeRef.current, files.data.support, files.data.tests, task.viewport, task.codeRules);
      setResult(r);
      recordAttempt(ct.id, r.passed);
    } catch (error) {
      // Not the learner's mistake (e.g. a part of the app failed to load after an update): no attempt is counted.
      const reason = error instanceof Error ? error.message : String(error);
      setResult({ passed: false, results: [], logs: [], ruleFailures: [], runtimeError: `${reason}\n${t.web.reloadAndCheck}` });
    } finally {
      setBusy(false);
    }
  };

  const reset = (): void => {
    if (!files.data) return;
    if (!confirm(t.code.resetFilesConfirm)) return;
    codeRef.current = { ...files.data.starter };
    editorRef.current?.setValue(files.data.starter[current] ?? '');
    setPreviewFiles({ ...files.data.starter });
    saveDraft(ct.id, codeRef.current);
    setResult(null);
  };

  const failed = progress?.failedAttempts ?? 0;
  const solved = progress?.status === 'solved';
  const revealSolution = (): void => {
    const early = !solved && failed < ATTEMPTS_BEFORE_SOLUTION;
    if (early && !confirm(t.code.solutionConfirm)) return;
    markSolutionViewed(ct.id);
    setShowSolution(true);
  };

  if (files.error) return <div className="p-8 text-bad">{t.code.loadFailed(files.error)}</div>;
  const panels: Panel[] = scripted ? ['preview', 'console', 'checks'] : ['preview', 'checks'];
  const consoleErrors = consoleLines.filter((line) => line.level === 'error').length;

  return (
    <div className="grid grid-cols-1 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(340px,2fr)_3fr]">
      <section className="scroll-thin border-line p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r lg:p-6">
        {header}
        <Markdown compact>{task.statement}</Markdown>
        {files.data && <SupportFiles files={files.data.support} />}
        <div className="mt-5 space-y-3">
          <HintsPanel taskId={ct.id} hints={task.hints} />
          {task.explanation && (failed > 0 || solved) && <ExplanationPanel text={task.explanation} />}
          {showSolution && files.data ? (
            <SolutionFiles data={files.data} />
          ) : (
            <button className="btn btn-ghost btn-sm" onClick={revealSolution}>
              {t.code.showSolution} {failed < ATTEMPTS_BEFORE_SOLUTION && !solved && <span className="text-faint">{t.code.after3}</span>}
            </button>
          )}
        </div>
      </section>

      {/* On a phone the statement comes first and the page scrolls; the editor and the preview get most of the screen. */}
      <section className="flex h-[88dvh] min-h-[560px] flex-col border-t-2 border-line lg:h-auto lg:min-h-0 lg:border-t-0">
        <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2">
          <div className="flex min-w-0 gap-1" role="tablist" aria-label={t.web.files}>
            {learnerNames.map((name) => (
              <button
                key={name}
                role="tab"
                aria-selected={name === current}
                onClick={() => setActiveFile(name)}
                className={`truncate rounded-md px-2 py-1 font-mono text-xs ${name === current ? 'bg-hover font-bold text-fg' : 'text-muted hover:text-fg'}`}
              >
                {ICON_OF[name]} {name}
              </button>
            ))}
          </div>
          <div className="flex-1" />
          <EditorModeToggle />
          <button className="btn btn-ghost btn-sm" onClick={reset} disabled={!files.data} title={t.code.resetTitle}>
            ↺ <span className="hidden sm:inline">{t.code.reset}</span>
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => void doCheck()} disabled={!files.data || busy} title="Ctrl+Enter">
            {busy ? t.code.checking : t.code.check}
          </button>
        </div>
        <div className="min-h-[220px] flex-1">
          {files.data ? (
            <CodeEditor
              key={`${ct.id}/${current}`}
              path={`file:///${ct.id}/${current}`}
              language={LANGUAGE_OF[current]}
              initialValue={codeRef.current[current] ?? initialFiles[current] ?? ''}
              tabSize={WEB_TAB_SIZE}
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
        <div className="flex h-[45%] min-h-[240px] flex-col border-t border-line bg-surface">
          <div className="flex gap-1 border-b border-line px-2">
            {panels.map((p) => (
              <button
                key={p}
                onClick={() => setPanel(p)}
                className={`-mb-px border-b-2 px-3 py-1.5 text-xs font-bold capitalize ${panel === p ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg'}`}
              >
                {t.code.panels[p]}
                {p === 'console' && consoleErrors > 0 && <span className="ml-1 rounded-full bg-bad-soft px-1.5 text-bad">{consoleErrors}</span>}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {/* The preview stays mounted while another panel is open, so a scripted page keeps running and logging. */}
            <div className={panel === 'preview' ? 'h-full' : 'hidden'}>
              {scripted ? (
                <ScriptPreview files={pageFiles} visit={task.visits[0]} onLine={addConsoleLine} />
              ) : (
                <PagePreview files={pageFiles} />
              )}
            </div>
            {panel === 'console' && <ConsoleView lines={consoleLines} onClear={() => setConsoleLines([])} />}
            {panel === 'checks' && (
              <div className="scroll-thin h-full overflow-y-auto p-3">
                <ChecksView result={result} busy={busy} onSimilar={onSimilar} next={next} />
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** What happened in the preview that the learner should know about (links and forms stay inside it): keys of `t.web`. */
const PREVIEW_NOTES = { link: 'linkNote', submit: 'submitNote' } as const;
type NoteKey = (typeof PREVIEW_NOTES)[keyof typeof PREVIEW_NOTES] | 'scriptLinkNote' | 'scriptSubmitNote';
const SCRIPT_NOTES: Record<PageNote, NoteKey> = { link: 'scriptLinkNote', submit: 'scriptSubmitNote' };

function WidthButtons({ widthId, onChange }: { widthId: PreviewWidth; onChange: (id: PreviewWidth) => void }): ReactElement {
  const t = useT();
  return (
    <>
      {PREVIEW_WIDTHS.map((w) => (
        <button
          key={w.id}
          onClick={() => onChange(w.id)}
          aria-pressed={w.id === widthId}
          className={`rounded-md px-2 py-0.5 ${w.id === widthId ? 'bg-hover font-bold text-fg' : 'text-muted hover:text-fg'}`}
        >
          {w.id === 'full' ? t.web.full : w.label}
        </button>
      ))}
    </>
  );
}

/**
 * Live preview of a page without scripts in a sandboxed iframe: forms validate, but are not sent;
 * links to other pages do not navigate away.
 */
function PagePreview({ files }: { files: Files }): ReactElement {
  const [widthId, setWidthId] = useState<PreviewWidth>('full');
  const [note, setNote] = useState<NoteKey | null>(null);
  const t = useT();
  const page = useMemo(() => buildPage(files), [files]);
  const unlinkedCss = files['styles.css'] !== undefined && !linksStylesheet(files['index.html'] ?? '');
  const width = PREVIEW_WIDTHS.find((w) => w.id === widthId)?.width ?? null;

  const onLoad = (frame: HTMLIFrameElement): void => {
    const doc = frame.contentDocument;
    if (!doc) return;
    setNote(null);
    doc.addEventListener(
      'click',
      (event) => {
        const link = (event.target as Element | null)?.closest?.('a[href]');
        const href = link?.getAttribute('href') ?? '';
        if (!link || href.startsWith('#')) return;
        event.preventDefault();
        setNote(PREVIEW_NOTES.link);
      },
      true,
    );
    doc.addEventListener(
      'submit',
      (event) => {
        event.preventDefault();
        setNote(PREVIEW_NOTES.submit);
      },
      true,
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 text-xs">
        <WidthButtons widthId={widthId} onChange={setWidthId} />
        {unlinkedCss && <span className="chip chip-warn">{t.web.unlinkedCss}</span>}
        {note && <span className="min-w-0 text-muted [overflow-wrap:anywhere]">{t.web[note]}</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-sunken">
        <iframe
          title={t.web.previewTitle}
          sandbox="allow-same-origin allow-forms"
          srcDoc={page}
          onLoad={(e) => onLoad(e.currentTarget)}
          className="h-full border-0 bg-white"
          style={{ width: width === null ? '100%' : `${width}px` }}
        />
      </div>
    </div>
  );
}

interface ScriptPreviewProps {
  files: Files;
  /** The first visit of the task: its localStorage is what the page starts with. */
  visit: WebVisit | undefined;
  onLine: (level: ConsoleLine['level'], text: string) => void;
}

/**
 * Live preview of a page with main.ts: the script is compiled and the page runs in an iframe with scripts but no
 * origin (it cannot reach the app). Its console and errors go to the Console panel; its localStorage is kept here,
 * so ↻ Reload shows what a returning visitor sees.
 */
function ScriptPreview({ files, visit, onLine }: ScriptPreviewProps): ReactElement {
  const [widthId, setWidthId] = useState<PreviewWidth>('full');
  const [note, setNote] = useState<NoteKey | null>(null);
  const t = useT();
  const [page, setPage] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const storageRef = useRef<Record<string, string>>({ ...visit?.localStorage });
  const onLineRef = useRef(onLine);
  onLineRef.current = onLine;
  const width = PREVIEW_WIDTHS.find((w) => w.id === widthId)?.width ?? null;
  const scriptFile = scriptFileOf(files);
  const missingScript = scriptFile !== undefined && !includesMainScript(files['index.html'] ?? '');
  const unlinkedCss = files['styles.css'] !== undefined && !linksStylesheet(files['index.html'] ?? '');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const compiled = await compilePageScript(files[scriptFile ?? 'main.ts'] ?? '', scriptFile);
      if (cancelled) return;
      onLineRef.current('system', tr().web.pageLoaded);
      compiled.diagnostics.forEach((d) => onLineRef.current('error', tr().web.tsLine(d.line, d.message)));
      if (compiled.js === undefined) {
        onLineRef.current('error', compiled.fatal ?? tr().web.notCompiled);
        return;
      }
      setNote(null);
      setPage(buildScriptPage(files, compiled.js, PAGE_RUNTIME, { mode: 'preview', visit: visit?.id ?? 'default', storage: storageRef.current }, compiled.vendor));
    })();
    return () => {
      cancelled = true;
    };
  }, [files, scriptFile, visit, reloads]);

  useEffect(() => {
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== frameRef.current?.contentWindow || !isPageMessage<FromPage>(event.data)) return;
      const message = event.data;
      if (message.type === 'log') onLineRef.current(message.log.level, message.log.text);
      if (message.type === 'error') onLineRef.current('error', `Uncaught ${message.message}`);
      if (message.type === 'note') setNote(SCRIPT_NOTES[message.note]);
      if (message.type === 'storage') storageRef.current = message.storage;
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const clearStorage = (): void => {
    storageRef.current = { ...visit?.localStorage };
    setReloads((n) => n + 1);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 text-xs">
        <WidthButtons widthId={widthId} onChange={setWidthId} />
        <button className="rounded-md px-2 py-0.5 text-muted hover:text-fg" onClick={() => setReloads((n) => n + 1)} title={t.web.reloadTitle}>
          {t.web.reload}
        </button>
        <button className="rounded-md px-2 py-0.5 text-muted hover:text-fg" onClick={clearStorage} title={t.web.clearStorageTitle}>
          {t.web.clearStorage}
        </button>
        {missingScript && <span className="chip chip-warn">{t.web.missingScript}</span>}
        {unlinkedCss && <span className="chip chip-warn">{t.web.unlinkedCss}</span>}
        {note && <span className="min-w-0 text-muted [overflow-wrap:anywhere]">{t.web[note]}</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-sunken">
        {page !== null && (
          <iframe
            ref={frameRef}
            title={t.web.previewTitle}
            sandbox="allow-scripts allow-forms"
            srcDoc={page}
            className="h-full border-0 bg-white"
            style={{ width: width === null ? '100%' : `${width}px` }}
          />
        )}
      </div>
    </div>
  );
}

function ConsoleView({ lines, onClear }: { lines: ConsoleLine[]; onClear: () => void }): ReactElement {
  const t = useT();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted">
        <span>{t.web.consoleIntro}</span>
        <div className="flex-1" />
        <button className="rounded-md px-2 py-0.5 hover:text-fg" onClick={onClear}>
          {t.web.clear}
        </button>
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-3 font-mono text-[13px]">
        {lines.length === 0 ? (
          <div className="text-muted">{t.web.nothingPrinted}</div>
        ) : (
          lines.map((line) => (
            <div key={line.id} className={`whitespace-pre-wrap border-b border-line py-1 [overflow-wrap:anywhere] ${CONSOLE_CLASS[line.level]}`}>
              {line.text}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function TestList({ tests }: { tests: TestResult[] }): ReactElement {
  return (
    <ul className="space-y-1.5">
      {tests.map((t) => (
        <li key={t.name} className={`rounded-lg px-3 py-2 text-sm ${t.passed ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
          <div className="flex gap-2">
            <span className={t.passed ? 'text-ok' : 'text-bad'}>{t.passed ? '✓' : '✗'}</span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{t.name}</span>
          </div>
          {!t.passed && t.error && <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap pl-5 font-mono text-[13px] text-fg/90">{t.error}</pre>}
          {!t.passed && t.hint && <div className="mt-1 pl-5 text-xs text-muted">💡 {t.hint}</div>}
        </li>
      ))}
    </ul>
  );
}

interface ChecksViewProps {
  result: WebCheckResult | null;
  busy: boolean;
  onSimilar?: () => void;
  next: TaskViewProps['next'];
}

function ChecksView({ result, busy, onSimilar, next }: ChecksViewProps): ReactElement {
  const t = useT();
  if (busy) return <div className="text-sm text-muted">{t.web.checking}</div>;
  if (!result) {
    return (
      <div className="text-sm text-muted">
        <Rich text={t.web.idle} />
      </div>
    );
  }
  const passedCount = result.results.filter((test) => test.passed).length;
  const codeErrors = result.codeErrors ?? [];
  const pageErrors = result.pageErrors ?? [];
  return (
    <div className="space-y-3">
      {result.passed ? (
        <Callout tone="ok" title={t.code.allPassed}>
          {t.web.allGreen(result.results.length)}
        </Callout>
      ) : (
        <Callout tone="bad" title={t.code.notPassed}>
          {result.results.length > 0 ? t.web.summary(passedCount, result.results.length) : t.web.fixAndCheck}
        </Callout>
      )}
      {result.timedOut && <Callout tone="bad" title={t.web.tooLong}>{t.web.tooLongText}</Callout>}
      {result.runtimeError && (
        <Callout tone="bad" title={t.web.notChecked}>
          <pre className="whitespace-pre-wrap font-mono text-[13px]">{result.runtimeError}</pre>
        </Callout>
      )}
      {codeErrors.length > 0 && (
        <div>
          <div className="text-sm font-bold text-bad">{t.web.tsErrors(codeErrors.length)}</div>
          <DiagnosticList items={codeErrors} />
        </div>
      )}
      {pageErrors.length > 0 && (
        <div>
          <div className="text-sm font-bold text-bad">{t.web.threw}</div>
          <ul className="mt-1 space-y-1">
            {pageErrors.map((message) => (
              <li key={message} className="whitespace-pre-wrap rounded-lg bg-sunken px-3 py-2 font-mono text-[13px] [overflow-wrap:anywhere]">
                {message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.ruleFailures.length > 0 && (
        <div>
          <div className="text-sm font-bold text-bad">{t.code.requirements}</div>
          <ul className="mt-1 space-y-1">
            {result.ruleFailures.map((m) => (
              <li key={m} className="rounded-lg bg-sunken px-3 py-2 text-sm">
                ✗ {m}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.results.length > 0 && <TestList tests={result.results} />}
      <NextActions passed={result.passed} onSimilar={onSimilar} next={next} />
    </div>
  );
}

function SupportFiles({ files }: { files: Files }): ReactElement | null {
  const t = useT();
  const entries = WEB_FILES.flatMap((name) => (files[name] === undefined ? [] : [[name, files[name] ?? ''] as const]));
  if (entries.length === 0) return null;
  return (
    <div className="mt-4 space-y-2">
      {entries.map(([name, code]) => (
        <Collapsible
          key={name}
          title={
            <span>
              {ICON_OF[name]} <span className="font-mono">{name}</span> <span className="font-normal text-muted">{t.web.partOfPage}</span>
            </span>
          }
        >
          <CodeBlock code={code} lang={LANGUAGE_OF[name]} />
        </Collapsible>
      ))}
    </div>
  );
}

function SolutionFiles({ data }: { data: WebTaskFiles }): ReactElement {
  const t = useT();
  const names = WEB_FILES.filter((name) => data.solution[name] !== undefined);
  return (
    <div className="card space-y-3 p-4">
      <div className="text-sm font-bold">{t.code.authorSolution}</div>
      {names.map((name) => (
        <div key={name}>
          <div className="mb-1 font-mono text-xs text-muted">{name}</div>
          <CodeBlock code={data.solution[name] ?? ''} lang={LANGUAGE_OF[name]} />
        </div>
      ))}
      <p className="text-xs text-muted">{t.web.canDiffer}</p>
    </div>
  );
}
