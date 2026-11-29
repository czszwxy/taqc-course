/**
 * `npm test`: the interface-language helpers (src/i18n) — Ukrainian plural forms and the Alt+M shortcut.
 * A slip here prints "5 уроки" or makes typing "ł" (AltGr+L) or "ь" switch the language.
 */
import assert from 'node:assert/strict';
import { enPlural, ukPlural } from '../src/i18n/plural';
import { isLanguageShortcut } from '../src/i18n/shortcut';

const lessons = (n: number): string => `${n} ${ukPlural(n, 'урок', 'уроки', 'уроків')}`;
const press = (part: Partial<KeyboardEvent> = {}) => ({
  code: 'KeyM',
  altKey: true,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  repeat: false,
  isComposing: false,
  ...part,
});

const ONE = 1;
const TWO = 2;
const FIVE = 5;
const ELEVEN = 11;
const TWENTY_ONE = 21;
const TWENTY_TWO = 22;

const checks: [string, () => void][] = [
  ['Ukrainian counts take one / few / many forms', () => {
    assert.deepEqual([ONE, TWO, FIVE, ELEVEN, TWENTY_ONE, TWENTY_TWO, 0].map(lessons), ['1 урок', '2 уроки', '5 уроків', '11 уроків', '21 урок', '22 уроки', '0 уроків']);
  }],
  ['English counts take one / other forms', () => assert.deepEqual([enPlural(ONE, 'day', 'days'), enPlural(TWO, 'day', 'days')], ['day', 'days'])],
  ['Alt+M switches the language', () => assert.equal(isLanguageShortcut(press()), true)],
  ['the physical M key counts in the Ukrainian layout too (the event has code KeyM)', () => assert.equal(isLanguageShortcut(press({ key: 'ь' })), true)],
  ['AltGr (Ctrl+Alt) is typing, not the shortcut', () => assert.equal(isLanguageShortcut(press({ ctrlKey: true })), false)],
  ['Alt+Shift+M is left alone (Alt+Shift switches the Windows keyboard layout)', () => assert.equal(isLanguageShortcut(press({ shiftKey: true })), false)],
  ['holding the keys switches once, not on every repeat', () => assert.equal(isLanguageShortcut(press({ repeat: true })), false)],
  ['plain M and other Alt keys do nothing', () => assert.deepEqual([isLanguageShortcut(press({ altKey: false })), isLanguageShortcut(press({ code: 'KeyL' }))], [false, false])],
];

const failures = checks.flatMap(([name, check]) => {
  try {
    check();
    return [];
  } catch (e) {
    return [`✗ ${name}\n  ${e instanceof Error ? e.message : String(e)}`];
  }
});
console.log(failures.length === 0 ? `Interface language: ${checks.length} checks passed.` : failures.join('\n'));
process.exitCode = failures.length === 0 ? 0 : 1;
