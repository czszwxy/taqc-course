import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { REACT_TYPE_FILES } from '../src/runner/react-files';

export interface FrameRuntimeBundle {
  /** One classic script: the runtime of a scripted web page (src/runner/dom/runtime.ts) with everything it imports. */
  code: string;
  /** Source files it was built from (absolute paths), so the dev server can rebuild it when they change. */
  inputs: string[];
}

export const FRAME_RUNTIME_ENTRY = 'src/runner/dom/runtime.ts';
/** Real setTimeout / clearTimeout for the runtime's own code, captured before Check puts the fake clock on window. */
const REAL_TIMERS = 'src/runner/dom/real-timers.ts';

/**
 * Bundles the page runtime with esbuild. The page of a scripted task has its own opaque origin, so it cannot import
 * app modules: the runtime travels inside the page as an inline script. Used by vite.config.ts (virtual:frame-runtime)
 * and by scripts/web-node.ts (the validator), so both get exactly the same code.
 */
export async function bundleFrameRuntime(root: string): Promise<FrameRuntimeBundle> {
  const result = await build({
    entryPoints: [path.join(root, FRAME_RUNTIME_ENTRY)],
    inject: [path.join(root, REAL_TIMERS)],
    absWorkingDir: root,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  return {
    code: result.outputFiles[0]?.text ?? '',
    inputs: Object.keys(result.metafile.inputs).map((file) => path.join(root, file)),
  };
}

const REACT_VENDOR_ENTRY = 'src/runner/dom/react-vendor.ts';
/** A start of an HTML comment would change how the browser reads the rest of an inline <script>. */
const HTML_COMMENT_OPEN = '<!--';

/**
 * React for React tasks (module 52+): the development build (React's warnings help a learner), one classic script
 * that sets `window.__qaModules`. It goes inline into the page like the runtime, so it must not contain "<!--".
 */
export async function bundleFrameReact(root: string): Promise<FrameRuntimeBundle> {
  const result = await build({
    entryPoints: [path.join(root, REACT_VENDOR_ENTRY)],
    absWorkingDir: root,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    define: { 'process.env.NODE_ENV': '"development"' },
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  const code = result.outputFiles[0]?.text ?? '';
  if (code.includes(HTML_COMMENT_OPEN)) throw new Error('The React bundle contains "<!--" and cannot go inline into a page.');
  return { code, inputs: Object.keys(result.metafile.inputs).map((file) => path.join(root, file)) };
}

/** The React type files (REACT_TYPE_FILES) read from node_modules, keyed by their compiler path. */
export function readReactTypes(root: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(REACT_TYPE_FILES).map(([compilerPath, file]) => [compilerPath, fs.readFileSync(path.join(root, 'node_modules', file), 'utf8')]),
  );
}
