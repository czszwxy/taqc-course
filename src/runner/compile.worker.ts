import ts from 'typescript';
import libs from 'virtual:ts-libs';
import { createCompiler, type CompileResult } from './compiler';

type Compile = (files: Record<string, string>) => CompileResult;

const compile = createCompiler(ts, libs);
let domCompile: Promise<Compile> | null = null;

/** The compiler for browser scripts (DOM types, loop guards) — its 1.4 MB of types load on first use only. */
async function loadDomCompile(): Promise<Compile> {
  const dom = await import('virtual:ts-dom-libs');
  return createCompiler(ts, { ...libs, ...dom.default }, { dom: true });
}

function getDomCompile(): Promise<Compile> {
  domCompile ??= loadDomCompile();
  return domCompile;
}

self.onmessage = async (e: MessageEvent<{ id: number; files: Record<string, string>; dom?: boolean }>) => {
  const { id, files, dom } = e.data;
  try {
    const run = dom ? await getDomCompile() : compile;
    const result = run(files);
    self.postMessage({ id, ...result });
  } catch (err) {
    self.postMessage({ id, fatal: err instanceof Error ? err.message : String(err) });
  }
};
