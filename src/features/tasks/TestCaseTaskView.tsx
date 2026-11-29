import { useEffect, useState } from 'react';
import { PRIORITIES, TEST_TYPES, type TestCaseModel, type TestCaseTask } from '../../content/schema';
import { useProgress } from '../progress/store';
import { Markdown } from '../../components/Markdown';
import { Callout } from '../../components/ui';
import { useT, type Dict } from '../../i18n';
import { checkTestCase, type FormValues } from './forms';
import { Field, ModelView, Select, StepsEditor, TextArea, TextInput } from './FormFields';
import { Collapsible, CopyForReview, ExplanationPanel, FailureList, HintsPanel, NextActions, SelfReviewChecklist, PlaygroundLink, reviewLines } from './shared';
import type { TaskViewProps } from './types';

interface TestCaseForm {
  title: string;
  preconditions: string;
  testData: string;
  steps: string[];
  expectedResult: string;
  priority: string;
  type: string;
}

const EMPTY: TestCaseForm = { title: '', preconditions: '', testData: '', steps: [''], expectedResult: '', priority: '', type: '' };
const DRAFT_SAVE_DELAY_MS = 400;
/** The model answer can be opened after this many failed checks (or earlier with a confirmation). */
const REVEAL_AFTER_FAILS = 2;
const SHORT_ROWS = 2;
const DATA_ROWS = 3;

export function testCaseRows(tc: TestCaseModel | TestCaseForm, f: Dict['fields']): [string, string | string[]][] {
  return [
    [f.title, tc.title],
    [f.type, tc.type],
    [f.priority, tc.priority],
    [f.preconditions, tc.preconditions],
    [f.testData, tc.testData],
    [f.steps, tc.steps.filter((s) => s.trim())],
    [f.expectedResult, tc.expectedResult],
  ];
}

export function TestCaseTaskView({ ct, header, onSimilar, next }: TaskViewProps) {
  const task = ct.task as TestCaseTask;
  const t = useT();
  const saveDraft = useProgress((s) => s.saveDraft);
  const recordAttempt = useProgress((s) => s.recordAttempt);
  const markSolutionViewed = useProgress((s) => s.markSolutionViewed);
  const progress = useProgress((s) => s.tasks[ct.id]);
  const [form, setForm] = useState<TestCaseForm>(() => {
    const d = useProgress.getState().drafts[ct.id] as Partial<TestCaseForm> | undefined;
    return { ...EMPTY, ...d };
  });
  const [result, setResult] = useState<{ passed: boolean; failures: string[] } | null>(null);
  const [showModel, setShowModel] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => saveDraft(ct.id, form), DRAFT_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [form, ct.id, saveDraft]);

  const set = <K extends keyof TestCaseForm>(k: K, v: TestCaseForm[K]) => {
    setForm((prev) => ({ ...prev, [k]: v }));
    if (result && !result.passed) setResult(null);
  };

  const submit = () => {
    const failures = checkTestCase(form as unknown as FormValues, task.rules, t.formRules);
    const passed = failures.length === 0;
    setResult({ passed, failures });
    recordAttempt(ct.id, passed);
    if (passed) setShowModel(true);
  };

  const failed = progress?.failedAttempts ?? 0;
  const solved = progress?.status === 'solved';
  const locked = Boolean(result?.passed);

  const revealModel = () => {
    if (!solved && failed < REVEAL_AFTER_FAILS && !confirm(t.common.modelConfirm)) return;
    markSolutionViewed(ct.id);
    setShowModel(true);
  };

  const reviewBundle = () =>
    [
      t.tasks.review.task(task.title),
      task.statement,
      t.testCase.reviewMine,
      ...reviewLines(testCaseRows(form, t.fields)),
      t.tasks.review.model,
      ...reviewLines(testCaseRows(task.model, t.fields)),
      t.tasks.review.criteria,
      ...task.checklist.map((c) => `- ${c}`),
      '',
      t.testCase.reviewAsk,
    ].join('\n\n');

  return (
    <div className="mx-auto max-w-4xl px-5 py-7 lg:px-8">
      {header}
      <Markdown>{task.statement}</Markdown>
      <PlaygroundLink id={task.playground} />

      <div className="card mt-6 space-y-4 p-5">
        <div className="text-sm font-semibold">{t.testCase.yours}</div>
        <Field label={t.fields.title} required hint={t.testCase.titleHint}>
          <TextInput value={form.title} onChange={(v) => set('title', v)} disabled={locked} placeholder={t.testCase.titlePlaceholder} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.fields.type} required>
            <Select value={form.type} onChange={(v) => set('type', v)} options={TEST_TYPES} disabled={locked} />
          </Field>
          <Field label={t.fields.priority} required>
            <Select value={form.priority} onChange={(v) => set('priority', v)} options={PRIORITIES} disabled={locked} />
          </Field>
        </div>
        <Field label={t.fields.preconditions} hint={t.testCase.preconditionsHint}>
          <TextArea value={form.preconditions} onChange={(v) => set('preconditions', v)} disabled={locked} rows={SHORT_ROWS} />
        </Field>
        <Field label={t.fields.testData} hint={t.testCase.testDataHint}>
          <TextArea value={form.testData} onChange={(v) => set('testData', v)} disabled={locked} rows={DATA_ROWS} />
        </Field>
        <Field label={t.fields.steps} required hint={t.testCase.stepsHint}>
          <StepsEditor steps={form.steps} onChange={(s) => set('steps', s)} disabled={locked} placeholder={t.testCase.stepsPlaceholder} />
        </Field>
        <Field label={t.fields.expectedResult} required hint={t.testCase.expectedHint}>
          <TextArea value={form.expectedResult} onChange={(v) => set('expectedResult', v)} disabled={locked} rows={SHORT_ROWS} />
        </Field>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!locked && (
            <button className="btn btn-primary" onClick={submit}>
              {t.testCase.submit}
            </button>
          )}
          <CopyForReview build={reviewBundle} />
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {result && !result.passed && <FailureList title={t.testCase.needsFixes} items={result.failures} />}
        {result?.passed && (
          <Callout tone="ok" title={t.common.allChecksPassed}>
            {t.testCase.passedText}
          </Callout>
        )}
        {result && <NextActions passed={result.passed} onSimilar={onSimilar} next={next} />}
        {task.explanation && (failed > 0 || solved) && <ExplanationPanel text={task.explanation} defaultOpen={result !== null && !result.passed} />}
        <HintsPanel taskId={ct.id} hints={task.hints} />
        {showModel ? (
          <>
            <Collapsible title={t.common.modelAnswer} defaultOpen>
              <ModelView rows={testCaseRows(task.model, t.fields)} />
            </Collapsible>
            <SelfReviewChecklist items={task.checklist} />
          </>
        ) : (
          <button className="btn btn-ghost btn-sm" onClick={revealModel}>
            {t.common.showModel}
          </button>
        )}
      </div>
    </div>
  );
}
