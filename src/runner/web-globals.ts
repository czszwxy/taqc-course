import { accessibleDescription, accessibleName, cleanText, headings, isHidden, role } from './web-a11y';
import { cssRules, formatRgba, simulateFocus, textContrast, toRgba } from './web-css';

/**
 * The globals every tests.js of a web page task sees (documented in CLAUDE.md): the page's document and window plus
 * small helpers. Shared by both checkers: the one that reads a script-free page from the app (web.ts) and the
 * runtime inside the sandboxed page of a scripted task (dom/runtime.ts).
 */

/** `value`, or a failed check with `message` when it is missing (e.g. `must($('h1'), 'The page has no <h1>.')`). */
export function must<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) throw Object.assign(new Error(message), { name: 'Missing' });
  return value;
}

export type SetViewport = (width: number, height?: number) => Promise<void>;

export function pageGlobals(doc: Document, win: Window, setViewport: SetViewport): Record<string, unknown> {
  return {
    document: doc,
    window: win,
    must,
    $: (selector: string) => doc.querySelector(selector),
    $$: (selector: string) => Array.from(doc.querySelectorAll(selector)),
    text: (el: Element | null) => cleanText(el?.textContent ?? ''),
    css: (el: Element, property: string) => win.getComputedStyle(el).getPropertyValue(property),
    box: (el: Element) => el.getBoundingClientRect(),
    /** A color property as "rgb(r, g, b)" whatever syntax the CSS used, e.g. color(btn, 'background-color'). */
    color: (el: Element, property = 'color') => formatRgba(toRgba(win.getComputedStyle(el).getPropertyValue(property))),
    /** Any CSS color written in a check ("#1d4ed8") in the same "rgb(…)" format. */
    rgb: (value: string) => formatRgba(toRgba(value)),
    contrast: textContrast,
    cssRules: () => cssRules(doc),
    role,
    accessibleName,
    accessibleDescription,
    isHidden,
    headings: () => headings(doc),
    simulateFocus: (el: Element) => simulateFocus(doc, el),
    /** Resizes the page (like turning a phone or resizing the window) and waits for the new layout. */
    setViewport,
  };
}
