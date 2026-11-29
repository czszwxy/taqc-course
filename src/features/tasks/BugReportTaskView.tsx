import { useEffect, useState } from 'react';
import { PRIORITIES, SEVERITIES, type BugReportModel, type BugReportTask, type KnownBug } from '../../content/schema';
import { useProgress } from '../progress/store';
import { Markdown } from '../../components/Markdown';
import { Callout, ProgressBar } from '../../components/ui';
import { useT, type Dict } from '../../i18n';
import { checkBugReportQuality, matchBug, type FormValues } from './forms';
import { Field, ModelView, Select, StepsEditor, TextArea, TextInput } from './FormFields';
import { Collapsible, CopyForReview, ExplanationPanel, FailureList, HintsPanel, NextActions, SelfReviewChecklist, PlaygroundLink, reviewLines } from './shared';
import type { TaskViewProps } from './types';

interface BugForm {
  title: string;
  environment: string;
  preconditions: string;
  steps: string[];
  testData: string;
  actualResult: string;
  expectedResult: string;
  severity: string;
  priority: string;
  attachments: string;
}

interface Draft {
  form: BugForm;
  found: string[];
}

const EMPTY: BugForm = {
  title: '',
  environment: '',
  preconditions: '',
  steps: [''],
  testData: '',
  actualResult: '',
  expectedResult: '',
  severity: '',
  priority: '',
  attachments: '',
};
const DRAFT_SAVE_DELAY_MS = 400;
const PERCENT = 100;
const SHORT_ROWS = 2;

type Outcome =
  | { kind: 'quality'; failures: string[] }
  | { kind: 'unmatched' }
  | { kind: 'duplicate'; bug: KnownBug }
  | { kind: 'severity'; bug: KnownBug }
  | { kind: 'found'; bug: KnownBug };

export function bugRows(b: BugReportModel | BugForm, f: Dict['fields']): [string, string | string[]][] {
  return [
    [f.summary, b.title],
    [f.severity, b.severity],
    [f.priority, b.priority],
    [f.environment, b.environment],
    [f.preconditions, b.preconditions],
    [f.stepsToReproduce, b.steps.filter((s) => s.trim())],
    [f.testData, b.testData],
    [f.actualResult, b.actualResult],
    [f.expectedResult, b.expectedResult],
    [f.attachments, b.attachments],
  ];
}

/** What the "Bug found" callout says: all found, the goal reached with bugs still hiding, or how many are left to the goal. */
function foundText(found: number, total: number, goal: number, t: Dict): string {
  if (found >= total) return t.bugReport.allFound;
  if (found >= goal) return t.bugReport.goalReached(total - found);
  return t.bugReport.toGoal(goal - found);
}

export function BugReportTaskView({ ct, header, next }: TaskViewProps) {
  const task = ct.task as BugReportTask;
  const t = useT();
  const saveDraft = useProgress((s) => s.saveDraft);
  const recordAttempt = useProgress((s) => s.recordAttempt);
  const markSolutionViewed = useProgress((s) => s.markSolutionViewed);
  const solved = useProgress((s) => s.tasks[ct.id]?.status === 'solved');
  const failed = useProgress((s) => s.tasks[ct.id]?.failedAttempts ?? 0);

  const [draft, setDraft] = useState<Draft>(() => {
    const d = useProgress.getState().drafts[ct.id] as Partial<Draft> | undefined;
    return { form: { ...EMPTY, ...d?.form }, found: d?.found ?? [] };
  });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [revealAll, setRevealAll] = useState(false);
  const { form, found } = draft;

  useEffect(() => {
    const timer = setTimeout(() => saveDraft(ct.id, draft), DRAFT_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, ct.id, saveDraft]);

  const set = <K extends keyof BugForm>(k: K, v: BugForm[K]) => {
    setDraft((d) => ({ ...d, form: { ...d.form, [k]: v } }));
    if (outcome && outcome.kind !== 'found') setOutcome(null);
  };

  const submit = () => {
    const values = form as unknown as FormValues;
    const failures = checkBugReportQuality(values, t.formRules);
    let result: Outcome;
    let newFound = found;
    if (failures.length) result = { kind: 'quality', failures };
    else {
      const m = matchBug(values, task.bugs, found);
      if (m.duplicateOf) result = { kind: 'duplicate', bug: m.duplicateOf };
      else if (!m.bug) result = { kind: 'unmatched' };
      else if (!m.bug.severity.includes(form.severity as BugReportModel['severity'])) result = { kind: 'severity', bug: m.bug };
      else {
        result = { kind: 'found', bug: m.bug };
        newFound = [...found, m.bug.id];
      }
    }
    setOutcome(result);
    setDraft({ form, found: newFound });
    recordAttempt(ct.id, newFound.length >= task.minBugs);
  };

  const startNewReport = () => {
    setDraft((d) => ({ ...d, form: { ...EMPTY, environment: d.form.environment, preconditions: d.form.preconditions } }));
    setOutcome(null);
    document.getElementById('bug-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const foundBugs = task.bugs.filter((b) => found.includes(b.id));
  const hiddenBugs = task.bugs.filter((b) => !found.includes(b.id));
  const goalReached = found.length >= task.minBugs;
  const locked = outcome?.kind === 'found';

  const reviewBundle = () =>
    [
      t.tasks.review.task(task.title),
      task.statement,
      t.bugReport.reviewMine,
      ...reviewLines(bugRows(form, t.fields)),
      t.tasks.review.criteria,
      ...task.checklist.map((c) => `- ${c}`),
      '',
      t.bugReport.reviewAsk,
    ].join('\n\n');

  return (
    <div className="mx-auto max-w-4xl px-5 py-7 lg:px-8">
      {header}
      <Markdown>{task.statement}</Markdown>
      <PlaygroundLink id={task.playground} />

      <div className="card mt-5 p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold">{t.bugReport.found(found.length, task.bugs.length)}</span>
          <span className={goalReached ? 'chip chip-ok' : 'chip'}>{t.bugReport.goal(task.minBugs)}</span>
        </div>
        <ProgressBar className="mt-2" percent={(found.length / task.bugs.length) * PERCENT} tone={goalReached ? 'ok' : 'accent'} />
        {foundBugs.length > 0 && (
          <div className="mt-3 space-y-2">
            {foundBugs.map((b) => (
              <Collapsible key={b.id} title={`✓ ${b.title}`}>
                <div className="mb-2 text-xs text-muted">{t.bugReport.modelReport}</div>
                <ModelView rows={bugRows(b.model, t.fields)} />
              </Collapsible>
            ))}
          </div>
        )}
      </div>

      <div id="bug-form" className="card mt-5 space-y-4 p-5">
        <div className="text-sm font-semibold">{t.bugReport.newReport}</div>
        <Field label={t.bugReport.summaryLabel} required hint={t.bugReport.summaryHint}>
          <TextInput value={form.title} onChange={(v) => set('title', v)} disabled={locked} placeholder={t.bugReport.summaryPlaceholder} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t.fields.severity} required hint={t.bugReport.severityHint}>
            <Select value={form.severity} onChange={(v) => set('severity', v)} options={SEVERITIES} disabled={locked} />
          </Field>
          <Field label={t.fields.priority} required hint={t.bugReport.priorityHint}>
            <Select value={form.priority} onChange={(v) => set('priority', v)} options={PRIORITIES} disabled={locked} />
          </Field>
          <Field label={t.fields.environment} required>
            <TextInput value={form.environment} onChange={(v) => set('environment', v)} disabled={locked} placeholder="Chrome 131, Windows 11" />
          </Field>
        </div>
        <Field label={t.fields.preconditions}>
          <TextArea value={form.preconditions} onChange={(v) => set('preconditions', v)} disabled={locked} rows={SHORT_ROWS} />
        </Field>
        <Field label={t.fields.stepsToReproduce} required hint={t.bugReport.stepsHint}>
          <StepsEditor steps={form.steps} onChange={(s) => set('steps', s)} disabled={locked} placeholder={t.testCase.stepsPlaceholder} />
        </Field>
        <Field label={t.fields.testData} hint={t.bugReport.testDataHint}>
          <TextArea value={form.testData} onChange={(v) => set('testData', v)} disabled={locked} rows={SHORT_ROWS} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.fields.actualResult} required>
            <TextArea value={form.actualResult} onChange={(v) => set('actualResult', v)} disabled={locked} />
          </Field>
          <Field label={t.fields.expectedResult} required hint={t.bugReport.expectedHint}>
            <TextArea value={form.expectedResult} onChange={(v) => set('expectedResult', v)} disabled={locked} />
          </Field>
        </div>
        <Field label={t.fields.attachments} hint={t.bugReport.attachmentsHint}>
          <TextInput value={form.attachments} onChange={(v) => set('attachments', v)} disabled={locked} />
        </Field>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!locked ? (
            <button className="btn btn-primary" onClick={submit}>
              {t.bugReport.submit}
            </button>
          ) : (
            <button className="btn btn-primary" onClick={startNewReport}>
              {t.bugReport.another}
            </button>
          )}
          <CopyForReview build={reviewBundle} />
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {outcome?.kind === 'quality' && <FailureList title={t.bugReport.notReady} items={outcome.failures} />}
        {outcome?.kind === 'unmatched' && (
          <Callout tone="warn" title={t.bugReport.unmatchedTitle}>
            {t.bugReport.unmatchedText}
          </Callout>
        )}
        {outcome?.kind === 'duplicate' && (
          <Callout tone="warn" title={t.bugReport.duplicateTitle(outcome.bug.title)}>
            {t.bugReport.duplicateText}
          </Callout>
        )}
        {outcome?.kind === 'severity' && (
          <Callout tone="warn" title={t.bugReport.severityTitle}>
            <Markdown compact>{t.bugReport.severityText(outcome.bug.title, form.severity, outcome.bug.severity, outcome.bug.severityWhy)}</Markdown>
          </Callout>
        )}
        {outcome?.kind === 'found' && (
          <>
            <Callout tone="ok" title={t.bugReport.foundTitle(outcome.bug.title)}>
              {foundText(found.length, task.bugs.length, task.minBugs, t)}
            </Callout>
            <Collapsible title={t.bugReport.compare} defaultOpen>
              <ModelView rows={bugRows(outcome.bug.model, t.fields)} />
            </Collapsible>
            <SelfReviewChecklist items={task.checklist} />
          </>
        )}
        {goalReached && next && <NextActions passed onSimilar={undefined} next={next} />}
        {task.explanation && (failed > 0 || solved) && <ExplanationPanel text={task.explanation} />}
        <HintsPanel taskId={ct.id} hints={task.hints} />
        {hiddenBugs.length > 0 &&
          (revealAll ? (
            <Collapsible title={t.bugReport.remaining(hiddenBugs.length)} defaultOpen>
              <div className="space-y-4">
                {hiddenBugs.map((b) => (
                  <div key={b.id}>
                    <div className="mb-1 font-semibold">{b.title}</div>
                    <ModelView rows={bugRows(b.model, t.fields)} />
                  </div>
                ))}
              </div>
            </Collapsible>
          ) : (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (!goalReached && !confirm(t.bugReport.revealConfirm)) return;
                markSolutionViewed(ct.id);
                setRevealAll(true);
              }}
            >
              {t.bugReport.reveal}
            </button>
          ))}
      </div>
    </div>
  );
}
