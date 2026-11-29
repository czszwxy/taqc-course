/**
 * Pure checking logic for structured answers (test cases, bug reports).
 * Shared by the UI and scripts/validate-content.ts.
 */
import type { FieldRule, KnownBug } from '../../content/schema';
import { en, type Dict } from '../../i18n/en';

type RuleTexts = Dict['formRules'];

export type FormValues = Record<string, string | string[]>;

/*
 * Task-defined pattern from content JSON, case-insensitive with the u flag, e.g. "негатив|negative":
 * matches "Negative test", rejects "positive".
 * https://regex101.com/?regex=%D0%BD%D0%B5%D0%B3%D0%B0%D1%82%D0%B8%D0%B2%7Cnegative&flags=iu&testString=Negative%20test
 */
const re = (pattern: string) => new RegExp(pattern, 'iu');

function asList(v: FieldRule['value']): string[] {
  if (Array.isArray(v)) return v;
  return v === undefined ? [] : [String(v)];
}

export function fieldText(values: FormValues, field: string): string {
  if (field === 'any') {
    return Object.values(values)
      .map((v) => (Array.isArray(v) ? v.join('\n') : v))
      .join('\n');
  }
  const v = values[field];
  return Array.isArray(v) ? v.join('\n') : (v ?? '');
}

/** Filled lines of a list field (or of a text field, one item per line). */
function filledItems(values: FormValues, field: string, text: string): string[] {
  const v = values[field];
  return Array.isArray(v) ? v.filter((s) => s.trim()) : text.split('\n').filter((s) => s.trim());
}

/** One check per rule kind: `text` = the field's trimmed text. */
const CHECKS: Record<FieldRule['check'], (r: FieldRule, text: string, values: FormValues) => boolean> = {
  required: (_r, text) => text.length > 0,
  minLength: (r, text) => text.length >= Number(r.value),
  minItems: (r, text, values) => filledItems(values, r.field, text).length >= Number(r.value),
  mentionsAny: (r, text) => asList(r.value).some((p) => re(p).test(text)),
  mentionsAll: (r, text) => asList(r.value).every((p) => re(p).test(text)),
  notMentions: (r, text) => !asList(r.value).some((p) => re(p).test(text)),
  equals: (r, text) => text.toLowerCase() === String(r.value).toLowerCase(),
  oneOf: (r, text) => asList(r.value).some((v) => v.toLowerCase() === text.toLowerCase()),
};

export function evaluateRules(rules: FieldRule[], values: FormValues): string[] {
  return rules.filter((r) => !CHECKS[r.check](r, fieldText(values, r.field).trim(), values)).map((r) => r.message);
}

const VAGUE = '^(it )?(works?|ok|okay|good|correct|fine|працює|все працює|ок|добре|норм)\\.?$';
const VAGUE_BUG = "^(it )?(doesn.?t work|not working|broken|не працює|баг|bug|error|помилка|зламано)\\.?!?$";

/** Shortest acceptable answers of the built-in rules (characters, or steps for `minItems`). */
const MIN_CASE_TITLE = 10;
const MIN_CASE_STEPS = 1;
const MIN_CASE_EXPECTED = 5;
const MIN_BUG_TITLE = 15;
const MIN_BUG_STEPS = 2;
const MIN_BUG_RESULT = 10;
const MIN = {
  caseTitle: MIN_CASE_TITLE,
  caseSteps: MIN_CASE_STEPS,
  caseExpected: MIN_CASE_EXPECTED,
  bugTitle: MIN_BUG_TITLE,
  bugSteps: MIN_BUG_STEPS,
  bugActual: MIN_BUG_RESULT,
  bugExpected: MIN_BUG_RESULT,
} as const;

/** Built-in quality rules; `m` = their messages in the interface language (English for the validator). */
const testCaseRules = (m: RuleTexts): FieldRule[] => [
  { field: 'title', check: 'minLength', value: MIN.caseTitle, message: m.caseTitle },
  { field: 'steps', check: 'minItems', value: MIN.caseSteps, message: m.caseSteps },
  { field: 'expectedResult', check: 'minLength', value: MIN.caseExpected, message: m.caseExpected },
  { field: 'expectedResult', check: 'notMentions', value: [VAGUE], message: m.caseVague },
  { field: 'priority', check: 'required', message: m.casePriority },
  { field: 'type', check: 'required', message: m.caseType },
];

const bugReportRules = (m: RuleTexts): FieldRule[] => [
  { field: 'title', check: 'minLength', value: MIN.bugTitle, message: m.bugTitle },
  { field: 'environment', check: 'required', message: m.bugEnvironment },
  { field: 'steps', check: 'minItems', value: MIN.bugSteps, message: m.bugSteps },
  { field: 'actualResult', check: 'minLength', value: MIN.bugActual, message: m.bugActual },
  { field: 'actualResult', check: 'notMentions', value: [VAGUE_BUG], message: m.bugVague },
  { field: 'expectedResult', check: 'minLength', value: MIN.bugExpected, message: m.bugExpected },
  { field: 'severity', check: 'required', message: m.bugSeverity },
  { field: 'priority', check: 'required', message: m.bugPriority },
];

/*
 * Runs of whitespace (spaces, tabs, new lines), collapsed to one space: matches "  " and "\n\t", rejects "a".
 * https://regex101.com/?regex=%5Cs%2B&flags=g&testString=Error%20%20shown%0A%20below
 */
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function checkTestCase(values: FormValues, rules: FieldRule[], m: RuleTexts = en.formRules): string[] {
  return [...evaluateRules(testCaseRules(m), values), ...evaluateRules(rules, values)];
}

export function checkBugReportQuality(values: FormValues, m: RuleTexts = en.formRules): string[] {
  const failures = evaluateRules(bugReportRules(m), values);
  const actual = norm(fieldText(values, 'actualResult'));
  const same = Boolean(actual) && actual === norm(fieldText(values, 'expectedResult'));
  return same ? [...failures, m.bugSame] : failures;
}

export interface BugMatch {
  /** Newly found bug. */
  bug: KnownBug | null;
  /** The report describes a bug that was already reported. */
  duplicateOf: KnownBug | null;
}

const MATCH_FIELDS = ['title', 'steps', 'testData', 'actualResult', 'expectedResult'];
const PRIMARY_FIELDS = ['title', 'actualResult'];

/**
 * Finds which known bug a report describes. A bug is a candidate when ALL its regexes match the report;
 * among candidates we prefer the one whose patterns appear in the summary/actual result (most specific).
 */
export function matchBug(values: FormValues, bugs: KnownBug[], alreadyFound: string[]): BugMatch {
  const full = MATCH_FIELDS.map((f) => fieldText(values, f)).join('\n');
  const primary = PRIMARY_FIELDS.map((f) => fieldText(values, f)).join('\n');
  const candidates = bugs
    .filter((b) => b.match.every((p) => re(p).test(full)))
    .map((b) => ({ b, score: b.match.filter((p) => re(p).test(primary)).length / b.match.length }))
    .sort((x, y) => y.score - x.score || Number(alreadyFound.includes(x.b.id)) - Number(alreadyFound.includes(y.b.id)));
  const best = candidates[0];
  if (!best) return { bug: null, duplicateOf: null };
  if (alreadyFound.includes(best.b.id)) {
    const fresh = candidates.find((c) => c.score === best.score && !alreadyFound.includes(c.b.id));
    return fresh ? { bug: fresh.b, duplicateOf: null } : { bug: null, duplicateOf: best.b };
  }
  return { bug: best.b, duplicateOf: null };
}
