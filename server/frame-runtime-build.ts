import path from 'node:path';
import { build } from 'esbuild';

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
