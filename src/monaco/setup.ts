import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import { TEST_GLOBALS_DTS } from '../runner/harness-dts';

// Use the locally bundled Monaco (no CDN) so the editor works offline.
(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker(_workerId: string, label: string) {
    if (label === 'typescript' || label === 'javascript') return new TsWorker();
    // Django templates of the module 43 tasks and the pages of web tasks (module 48+) are edited as HTML.
    if (label === 'html') return new HtmlWorker();
    if (label === 'css') return new CssWorker();
    return new EditorWorker();
  },
};

const ts = monaco.languages.typescript;
/** TypeScript's ModuleDetectionKind.Force (Monaco does not export the enum). */
const MODULE_DETECTION_FORCE = 3;
/** TypeScript's JsxEmit.ReactJSX: JSX in .tsx files means React's automatic runtime, as in the app's compiler. */
const JSX_REACT_JSX = 4;
ts.typescriptDefaults.setCompilerOptions({
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.NodeJs,
  strict: true,
  noImplicitReturns: true,
  allowNonTsExtensions: true,
  noEmit: true,
  // Every file is a module, as in the app's own compiler: a page script's `const name` must not clash with window.name.
  moduleDetection: MODULE_DETECTION_FORCE,
  jsx: JSX_REACT_JSX,
});

let reactTypes: Promise<void> | null = null;

async function addReactTypes(): Promise<void> {
  const { default: files } = await import('virtual:ts-react-types');
  Object.entries(files).forEach(([file, text]) => ts.typescriptDefaults.addExtraLib(text, `file://${file}`));
}

/** React's types for .tsx editors (React tasks, module 52+): ~1.1 MB, loaded once, when the first React task opens. */
export function ensureReactTypes(): Promise<void> {
  reactTypes ??= addReactTypes();
  return reactTypes;
}
ts.typescriptDefaults.setEagerModelSync(true);
// describe / it / expect for tasks where the learner writes tests.
ts.typescriptDefaults.addExtraLib(TEST_GLOBALS_DTS, 'file:///qa-academy/test-globals.d.ts');

// Mirror the "Lime studio" palette in src/index.css: lime-tinted near-black (dark) and pale lime paper (light).
monaco.editor.defineTheme('qa-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#0a0b08',
    'editorGutter.background': '#0a0b08',
    'editor.lineHighlightBackground': '#181a13',
    'editorLineNumber.foreground': '#6b7160',
    'editorLineNumber.activeForeground': '#c1c7b3',
    'editor.selectionBackground': '#3d4a1f',
  },
});
monaco.editor.defineTheme('qa-light', {
  base: 'vs',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#fcfef9',
    'editorGutter.background': '#fcfef9',
    'editor.lineHighlightBackground': '#eef2e4',
    'editorLineNumber.foreground': '#8e947f',
    'editorLineNumber.activeForeground': '#4f5442',
    'editor.selectionBackground': '#dcefb0',
  },
});

loader.config({ monaco });

export { monaco };
