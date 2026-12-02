import type { WebFile, WebRule } from '../content/schema';
import type { PageConfig } from './dom/protocol';

/**
 * Pure string helpers of web page tasks (no DOM): how the learner's files become one page, and code rules.
 * Used by the app (web.ts, WebTaskView) and by scripts/validate-content.ts in Node.
 */

/** Learner file names in a task folder → the page file they become (starter.html → index.html). */
export const LEARNER_FILE_OF: Record<string, WebFile> = {
  html: 'index.html',
  css: 'styles.css',
  ts: 'main.ts',
  tsx: 'main.tsx',
};

/** Page scripts a task can have: main.tsx (React, module 52+) or main.ts (module 51). */
const SCRIPT_FILES = ['main.tsx', 'main.ts'] as const;
export type ScriptFile = (typeof SCRIPT_FILES)[number];

/** The page's script file, if it has one. */
export function scriptFileOf(files: Partial<Record<WebFile, string>>): ScriptFile | undefined {
  return SCRIPT_FILES.find((file) => files[file] !== undefined);
}

/*
 * A <link> tag: matches `<link rel="stylesheet" href="styles.css">` and `<link rel=icon href=x.png />`,
 * rejects `<linkx>` and `<a href="styles.css">`. https://regex101.com/?regex=%3Clink%5Cb%5B%5E%3E%5D*%3E&flags=gi
 */
const LINK_TAG = /<link\b[^>]*>/gi;
/*
 * rel="stylesheet" inside a tag: matches `rel="stylesheet"`, `rel='stylesheet'`, `rel=stylesheet`,
 * rejects `rel="icon"` and `rel="stylesheets"`. https://regex101.com/?regex=%5Cbrel%5Cs*%3D%5Cs*%5B%22'%5D%3Fstylesheet%5Cb(%3F!s)&flags=i
 */
const STYLESHEET_REL = /\brel\s*=\s*["']?stylesheet\b(?!s)/i;
/*
 * href pointing at the task's stylesheet: matches `href="styles.css"`, `href='./styles.css'`, `href=styles.css>`,
 * rejects `href="css/styles.css"` and `href="styles.css.bak"`.
 * https://regex101.com/?regex=%5Cbhref%5Cs*%3D%5Cs*%5B%22'%5D%3F(%3F%3A%5C.%5C%2F)%3Fstyles%5C.css(%3F%3D%5B%22'%5Cs%3E%2F%5D)&flags=i
 */
const STYLES_HREF = /\bhref\s*=\s*["']?(?:\.\/)?styles\.css(?=["'\s>/])/i;

function isStylesLink(tag: string): boolean {
  return STYLESHEET_REL.test(tag) && STYLES_HREF.test(tag);
}

/** true when the HTML loads styles.css with a <link rel="stylesheet">, the way a real page would. */
export function linksStylesheet(html: string): boolean {
  return (html.match(LINK_TAG) ?? []).some(isStylesLink);
}

/**
 * The page as the browser gets it: index.html with styles.css put in place of its <link> (like a real browser,
 * a page that does not link the stylesheet gets no styles).
 */
export function buildPage(files: Partial<Record<WebFile, string>>): string {
  const html = files['index.html'] ?? '';
  const css = files['styles.css'];
  if (css === undefined) return html;
  return html.replace(LINK_TAG, (tag) => (isStylesLink(tag) ? `<style data-file="styles.css">\n${css}\n</style>` : tag));
}

/*
 * An empty <script> element, the way a page loads a file: matches `<script type="module" src="main.ts"></script>`
 * and `<script src=main.ts defer></script>`, rejects `<scripts>` and a script with code inside.
 * https://regex101.com/?regex=%3Cscript%5Cb%5B%5E%3E%5D*%3E%5Cs*%3C%5C%2Fscript%5Cs*%3E&flags=gi
 */
const SCRIPT_TAG = /<script\b[^>]*>\s*<\/script\s*>/gi;
/*
 * src pointing at the task's script (group 1 = the file): matches `src="main.ts"`, `src='./main.tsx'`,
 * `src=main.ts>`, rejects `src="js/main.ts"` and `src="main.js"`.
 * https://regex101.com/?regex=%5Cbsrc%5Cs*%3D%5Cs*%5B%22'%5D%3F(%3F%3A%5C.%5C%2F)%3F(main%5C.tsx%3F)(%3F%3D%5B%22'%5Cs%3E%2F%5D)&flags=i
 */
const MAIN_SRC = /\bsrc\s*=\s*["']?(?:\.\/)?(main\.tsx?)(?=["'\s>/])/i;
/*
 * A script that waits for the whole HTML: matches `type="module"`, `type=module` and `defer`,
 * rejects `type="text/javascript"` and `deferred`.
 * https://regex101.com/?regex=%5Cbtype%5Cs*%3D%5Cs*%5B%22'%5D%3Fmodule%5Cb%7C%5Cbdefer%5Cb(%3F!%5B%5Cw-%5D)&flags=i
 */
const WAITS_FOR_HTML = /\btype\s*=\s*["']?module\b|\bdefer\b(?![\w-])/i;
/*
 * The start of <head> (or of <html> when there is no head): matches `<head>` and `<html lang="uk">`,
 * rejects `<header>`. https://regex101.com/?regex=%3Chead%5Cb(%3F!er)%5B%5E%3E%5D*%3E&flags=i
 */
const HEAD_OPEN = /<head\b(?!er)[^>]*>/i;
// The <html> tag: matches `<html lang="uk">`, rejects `<htmlx>`. https://regex101.com/?regex=%3Chtml%5Cb%5B%5E%3E%5D*%3E&flags=i
const HTML_OPEN = /<html\b[^>]*>/i;
// "</script" anywhere (also "</SCRIPT"): it would end an inline script early. https://regex101.com/?regex=%3C%5C%2F(script)&flags=gi
const SCRIPT_END = /<\/(script)/gi;
// "<" in JSON put inside a <script>: matches every "<", e.g. in "<b>". https://regex101.com/?regex=%3C&flags=g
const LESS_THAN = /</g;

/** true when index.html loads main.ts with a <script src="main.ts">, the way a real page (with Vite) would. */
export function includesMainScript(html: string): boolean {
  return (html.match(SCRIPT_TAG) ?? []).some((tag) => MAIN_SRC.test(tag));
}

/** Code put inside an inline <script>: a "</script" in a string must not end the element. */
function inlineCode(code: string): string {
  return code.replace(SCRIPT_END, '<\\/$1');
}

/**
 * The compiled page script as the page runs it: a CommonJS module with its own `exports` and a `require` that gives
 * the modules of the React bundle (react-vendor.ts) — the only imports a page script has.
 */
function wrapScript(js: string): string {
  const require = `function (name) { var found = window.__qaModules && window.__qaModules[name]; if (!found) throw new Error('Cannot import "' + name + '": a page script can import only react and react-dom.'); return found; }`;
  return `(function (exports, require) {\n${js}\n})({}, ${require});`;
}

/**
 * The page of a scripted web task: index.html with styles.css inlined, the runtime first in <head> (it must set up
 * storage, fetch and timers before anything else runs) and the compiled main.ts in place of its <script> tag — a
 * module / defer script waits for the HTML, a plain one runs where it stands, as in a real browser.
 */
export function buildScriptPage(files: Partial<Record<WebFile, string>>, js: string, runtime: string, config: PageConfig, vendor?: string): string {
  // React tasks: the React bundle runs right after the runtime, before the page's own script.
  const vendorScript = vendor === undefined ? '' : `\n<script>${inlineCode(vendor)}</script>`;
  const prelude = `<script>window.__qaConfig = ${JSON.stringify(config).replace(LESS_THAN, '\\u003c')};</script>\n<script>${inlineCode(runtime)}</script>${vendorScript}`;
  const withScript = buildPage(files).replace(SCRIPT_TAG, (tag) => {
    const file = MAIN_SRC.exec(tag)?.[1];
    if (file === undefined) return tag;
    const type = WAITS_FOR_HTML.test(tag) ? ' type="module"' : '';
    return `<script${type} data-file="${file}">\n${inlineCode(wrapScript(js))}\n</script>`;
  });
  if (HEAD_OPEN.test(withScript)) return withScript.replace(HEAD_OPEN, (tag) => `${tag}\n${prelude}`);
  if (HTML_OPEN.test(withScript)) return withScript.replace(HTML_OPEN, (tag) => `${tag}\n${prelude}`);
  return `${prelude}\n${withScript}`;
}

/*
 * Comments are ignored by code rules: HTML `<!-- … -->` (matches "<!-- <b>old</b> -->") and CSS `/* … *\/`
 * (matches "/* color: red; *\/"). https://regex101.com/?regex=%3C!--%5B%5Cs%5CS%5D*%3F--%3E&flags=g
 */
const HTML_COMMENT = /<!--[\s\S]*?-->/g;
// CSS comment: matches "/* color: red; *\/", rejects "color: red;". https://regex101.com/?regex=%2F%5C*%5B%5Cs%5CS%5D*%3F%5C*%2F&flags=g
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g;

/*
 * A TypeScript line comment and what is before it: matches " // TODO" in "x = 1; // TODO", but not the "//" of
 * "https://api.gadgetly.test" (a ':' right before it). https://regex101.com/?regex=(%5E%7C%5B%5E%3A%5D)%5C%2F%5C%2F.*%24&flags=gm
 */
const TS_LINE_COMMENT = /(^|[^:])\/\/.*$/gm;

const STRIP_COMMENTS: Record<WebFile, (code: string) => string> = {
  'index.html': (code) => code.replace(HTML_COMMENT, ''),
  'styles.css': (code) => code.replace(CSS_COMMENT, ''),
  'main.ts': (code) => code.replace(CSS_COMMENT, '').replace(TS_LINE_COMMENT, '$1'),
  'main.tsx': (code) => code.replace(CSS_COMMENT, '').replace(TS_LINE_COMMENT, '$1'),
};

export function stripWebComments(file: WebFile, code: string): string {
  return STRIP_COMMENTS[file](code);
}

/** Default flags of web rules: HTML and CSS are case-insensitive, and ^ / $ work per line. */
const DEFAULT_RULE_FLAGS = 'im';

/** Messages of the rules the learner's files break. A rule without `file` looks at all learner files together. */
export function evaluateWebRules(learner: Partial<Record<WebFile, string>>, rules: WebRule[]): string[] {
  const clean = (file: WebFile): string => stripWebComments(file, learner[file] ?? '');
  const files = Object.keys(learner) as WebFile[];
  return rules
    .filter((rule) => {
      const text = rule.file ? clean(rule.file) : files.map(clean).join('\n');
      /*
       * Task-defined pattern from content JSON, e.g. style\s*= (forbid inline styles):
       * matches "<p style=red>", rejects "<p class=note>".
       * https://regex101.com/?regex=style%5Cs*%3D&flags=im
       */
      const found = new RegExp(rule.pattern, rule.flags ?? DEFAULT_RULE_FLAGS).test(text);
      return rule.kind === 'require' ? !found : found;
    })
    .map((rule) => rule.message);
}
