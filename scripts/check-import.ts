/**
 * `npm test`: the check of imported progress files (src/features/progress/importFile.ts). A file can come from anyone,
 * so a wrong shape must be refused before it replaces this browser's progress and the account's.
 */
import assert from 'node:assert/strict';
import { parseProgress } from '../src/features/progress/importFile';

const T = '2026-01-01T10:00:00.000Z';
const solved = { status: 'solved', attempts: 1, failedAttempts: 0, hintsUsed: 0, solutionViewed: false, solvedAt: T, updatedAt: T };
const good = { tasks: { 'a/b/c': solved }, drafts: { 'a/b/c': 'code', 'a/b/d': { field: 'text' } }, draftTimes: {}, theoryRead: { 'a/b': T }, verifiedLinks: { 'https://x.test': true }, undone: {} };

const checks: [string, () => void][] = [
  ['a real export loads unchanged', () => assert.deepEqual(parseProgress(good), good)],
  ['an older file without the newer fields gets empty ones', () => {
    const parsed = parseProgress({ tasks: { 'a/b/c': { status: 'attempted' } } });
    assert.deepEqual(parsed?.drafts, {});
    assert.equal(parsed?.tasks['a/b/c']?.attempts, 0);
  }],
  ['unknown keys are dropped', () => assert.equal('evil' in (parseProgress({ ...good, evil: 1 }) ?? {}), false)],
  ['no tasks: not a progress file', () => assert.equal(parseProgress({ drafts: {} }), null)],
  ['a task with a wrong status is refused', () => assert.equal(parseProgress({ tasks: { x: { ...solved, status: 'hacked' } } }), null)],
  ['negative counters are refused', () => assert.equal(parseProgress({ tasks: { x: { ...solved, attempts: -1 } } }), null)],
  ['a non-string date is refused', () => assert.equal(parseProgress({ ...good, theoryRead: { x: { a: 1 } } }), null)],
  ['a made-up time is refused (it would win every later merge)', () => assert.equal(parseProgress({ ...good, draftTimes: { 'a/b/c': '9999' } }), null)],
  ['an emptied draft ("start this task fresh") loads', () => assert.notEqual(parseProgress({ ...good, drafts: { 'a/b/c': null }, draftTimes: { 'a/b/c': T } }), null)],
  ['the last page must be a path of this app', () => {
    assert.notEqual(parseProgress({ ...good, last: { path: '/learn/a/b', title: 'B', at: T } }), null);
    assert.equal(parseProgress({ ...good, last: { path: '//evil.example', title: 'B', at: T } }), null);
    assert.equal(parseProgress({ ...good, last: { path: 'https://evil.example', title: 'B', at: T } }), null);
  }],
  ['not an object at all', () => {
    assert.equal(parseProgress(null), null);
    assert.equal(parseProgress('text'), null);
  }],
];

checks.forEach(([name, run]) => {
  try {
    run();
  } catch (err) {
    console.error(`✗ ${name}`);
    throw err;
  }
});
console.log(`Import: ${checks.length} checks passed.`);
