import ts from 'typescript';
import libs from 'virtual:ts-libs';
import { createCompiler, type CompileResult } from './compiler';

type Compile = (files: Record<string, string>) => CompileResult;

const compile = createCompiler(ts, libs);
let domCompile: Promise<Compile> | null = null;
let reactCompile: Promise<Compile> | null = null;

async function domLibs(): Promise<Record<string, string>> {
  const dom = await import('virtual:ts-dom-libs');
  return { ...libs, ...dom.default };
}

/** The compiler for browser scripts (DOM types, loop guards) — its 1.4 MB of types load on first use only. */
async function loadDomCompile(): Promise<Compile> {
  return createCompiler(ts, await domLibs(), { dom: true });
}

/** The same plus React's types (another ~1.1 MB) for .tsx page scripts — loaded only by React tasks. */
async function loadReactCompile(): Promise<Compile> {
  const [allLibs, react] = await Promise.all([domLibs(), import('virtual:ts-react-types')]);
  return createCompiler(ts, allLibs, { dom: true, typeFiles: react.default });
}

function getBrowserCompile(react: boolean): Promise<Compile> {
  if (react) {
    reactCompile ??= loadReactCompile();
    return reactCompile;
  }
  domCompile ??= loadDomCompile();
  return domCompile;
}

self.onmessage = async (e: MessageEvent<{ id: number; files: Record<string, string>; dom?: boolean }>) => {
  const { id, files, dom } = e.data;
  try {
    const react = Object.keys(files).some((file) => file.endsWith('.tsx'));
    const run = dom ? await getBrowserCompile(react) : compile;
    const result = run(files);
    self.postMessage({ id, ...result });
  } catch (err) {
    self.postMessage({ id, fatal: err instanceof Error ? err.message : String(err) });
  }
};
