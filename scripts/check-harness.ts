/**
 * `npm test`: the deep equality behind toEqual / toStrictEqual in the hidden tests (src/runner/harness.ts).
 * A wrong solution must not pass because the compare is looser than Jest's.
 */
import assert from 'node:assert/strict';
import { deepEqual } from '../src/runner/harness';

/** Length of an array made with `new Array(n)`: all its slots are empty. */
const EMPTY_SLOTS = 3;

const checks: [string, () => void][] = [
  ['equal arrays match', () => assert.equal(deepEqual(['a', ['b', 'c']], ['a', ['b', 'c']]), true)],
  ['a trailing undefined is an extra item', () => assert.equal(deepEqual(['a', 'b', undefined], ['a', 'b']), false)],
  ['empty slots of new Array(n) are extra items', () => assert.equal(deepEqual(new Array(EMPTY_SLOTS), []), false)],
  ['objects still ignore undefined properties', () => assert.equal(deepEqual({ a: 'x', b: undefined }, { a: 'x' }), true)],
  ['a different value is caught', () => assert.equal(deepEqual({ a: ['x'] }, { a: ['y'] }), false)],
];

checks.forEach(([name, run]) => {
  try {
    run();
  } catch (e) {
    console.error(`FAIL ${name}\n${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
});
console.log(`Harness: ${checks.length} checks passed.`);
