import type * as TS from 'typescript';
import { DEFAULT_LIB, DOM_LIBS } from './lib-files';
import { LOOP_LIMIT, LOOP_LIMIT_HOOK } from './dom/protocol';

export interface CompileDiagnostic {
  file: string;
  line: number;
  column: number;
  code: number;
  message: string;
  category: 'error' | 'warning';
}

export interface CompileResult {
  diagnostics: CompileDiagnostic[];
  /** Emitted JavaScript, keyed by output path (e.g. "/solution.js"). */
  outputs: Record<string, string>;
}

export interface CompilerOptions {
  /**
   * Browser scripts of web page tasks (module 51+): the DOM types are available, every file is a module (so a
   * learner's `const name` does not clash with the global `window.name`), and every loop gets a guard that stops it
   * after LOOP_LIMIT turns — a half-typed loop in the live preview must not freeze the page.
   */
  dom?: boolean;
  /**
   * Declaration files by absolute path (e.g. `/node_modules/@types/react/index.d.ts`, see react-files.ts): what
   * `import … from 'react'` resolves to. With `dom`, JSX compiles to `react/jsx-runtime` calls.
   */
  typeFiles?: Record<string, string>;
}

/** '/node_modules/@types/react/index.d.ts' → ['/node_modules', '/node_modules/@types', '/node_modules/@types/react']. */
function parentDirs(file: string): string[] {
  const parts = file.split('/').slice(1, -1);
  return parts.map((_, i) => `/${parts.slice(0, i + 1).join('/')}`);
}

const LIB_DIR = '/lib/';

/**
 * Creates a compile function backed by the real TypeScript compiler and an in-memory file system.
 * Pure: works in a Web Worker (browser) and in Node (validate-content script).
 */
export function createCompiler(ts: typeof TS, libFiles: Record<string, string>, compilerOptions: CompilerOptions = {}) {
  const libCache = new Map<string, TS.SourceFile>();
  const dom = compilerOptions.dom === true;
  const typeFiles = compilerOptions.typeFiles ?? {};
  const typeDirs = new Set(Object.keys(typeFiles).flatMap(parentDirs));

  const options: TS.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10,
    lib: dom ? [DEFAULT_LIB, ...DOM_LIBS] : [DEFAULT_LIB],
    strict: true,
    noImplicitReturns: true,
    noFallthroughCasesInSwitch: true,
    esModuleInterop: true,
    skipLibCheck: true,
    types: [],
    noEmitOnError: false,
    newLine: ts.NewLineKind.LineFeed,
    ...(dom ? { moduleDetection: ts.ModuleDetectionKind.Force, jsx: ts.JsxEmit.ReactJSX } : {}),
  };
  const transformers: TS.CustomTransformers = dom ? { before: [loopGuard(ts)] } : {};

  return function compile(files: Record<string, string>): CompileResult {
    const outputs: Record<string, string> = {};
    const libName = (fileName: string) => (fileName.startsWith(LIB_DIR) ? fileName.slice(LIB_DIR.length) : null);

    const host: TS.CompilerHost = {
      getSourceFile(fileName, languageVersion) {
        const lib = libName(fileName);
        if (lib !== null) {
          let sf = libCache.get(lib);
          if (!sf) {
            const text = libFiles[lib];
            if (text === undefined) return undefined;
            sf = ts.createSourceFile(fileName, text, languageVersion);
            libCache.set(lib, sf);
          }
          return sf;
        }
        const typeText = typeFiles[fileName];
        if (typeText !== undefined) {
          const cached = libCache.get(fileName) ?? ts.createSourceFile(fileName, typeText, languageVersion);
          libCache.set(fileName, cached);
          return cached;
        }
        const text = files[fileName];
        return text === undefined ? undefined : ts.createSourceFile(fileName, text, languageVersion);
      },
      getDefaultLibFileName: () => LIB_DIR + DEFAULT_LIB,
      writeFile: (fileName, text) => {
        outputs[fileName] = text;
      },
      getCurrentDirectory: () => '/',
      getCanonicalFileName: (f) => f,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => '\n',
      fileExists: (f) => {
        const lib = libName(f);
        return lib !== null ? lib in libFiles : f in files || f in typeFiles;
      },
      readFile: (f) => {
        const lib = libName(f);
        return lib !== null ? libFiles[lib] : (files[f] ?? typeFiles[f]);
      },
      // A relative "./" import (react/jsx-runtime → "./") asks for the folder with a trailing slash.
      directoryExists: (d) => d === '/' || d === '/lib' || d === LIB_DIR || typeDirs.has(d.endsWith('/') ? d.slice(0, -1) : d),
      getDirectories: () => [],
    };

    const program = ts.createProgram({ rootNames: Object.keys(files), options, host });
    const diagnostics = ts.getPreEmitDiagnostics(program).map((d) => toDiagnostic(ts, d));
    program.emit(undefined, undefined, undefined, undefined, transformers);
    return { diagnostics, outputs };
  };
}

/**
 * Puts a counter into every loop: `{ let n = 0; while (…) { if (++n > LOOP_LIMIT) { __qaLoopLimit(); break; } … } }`.
 * A labelled loop keeps its label on the loop itself, so `continue outer` still works.
 */
function loopGuard(ts: typeof TS): TS.TransformerFactory<TS.SourceFile> {
  return (context) => {
    const f = context.factory;

    const withBody = (loop: TS.IterationStatement, body: TS.Statement): TS.IterationStatement => {
      if (ts.isForStatement(loop)) return f.updateForStatement(loop, loop.initializer, loop.condition, loop.incrementor, body);
      if (ts.isForInStatement(loop)) return f.updateForInStatement(loop, loop.initializer, loop.expression, body);
      if (ts.isForOfStatement(loop)) return f.updateForOfStatement(loop, loop.awaitModifier, loop.initializer, loop.expression, body);
      if (ts.isWhileStatement(loop)) return f.updateWhileStatement(loop, loop.expression, body);
      if (ts.isDoStatement(loop)) return f.updateDoStatement(loop, body, loop.expression);
      return loop;
    };

    /** The loop (children already visited) with a guard first in its body, and the counter's declaration. */
    const guard = (loop: TS.IterationStatement): { counter: TS.Statement; loop: TS.IterationStatement } => {
      const name = f.createUniqueName('__qaLoop');
      const overLimit = f.createBinaryExpression(
        f.createPrefixUnaryExpression(ts.SyntaxKind.PlusPlusToken, name),
        ts.SyntaxKind.GreaterThanToken,
        f.createNumericLiteral(LOOP_LIMIT),
      );
      const stop = f.createIfStatement(
        overLimit,
        f.createBlock([f.createExpressionStatement(f.createCallExpression(f.createIdentifier(LOOP_LIMIT_HOOK), undefined, [])), f.createBreakStatement()], true),
      );
      const body = loop.statement;
      const statements = ts.isBlock(body) ? body.statements : [body];
      const counter = f.createVariableStatement(
        undefined,
        f.createVariableDeclarationList([f.createVariableDeclaration(name, undefined, undefined, f.createNumericLiteral(0))], ts.NodeFlags.Let),
      );
      return { counter, loop: withBody(loop, f.createBlock([stop, ...statements], true)) };
    };

    const visit = (node: TS.Node): TS.Node => {
      if (ts.isLabeledStatement(node) && ts.isIterationStatement(node.statement, false)) {
        const inner = ts.visitEachChild(node.statement, visit, context);
        const guarded = guard(inner);
        return f.createBlock([guarded.counter, f.updateLabeledStatement(node, node.label, guarded.loop)], true);
      }
      if (ts.isIterationStatement(node, false)) {
        const guarded = guard(ts.visitEachChild(node, visit, context));
        return f.createBlock([guarded.counter, guarded.loop], true);
      }
      return ts.visitEachChild(node, visit, context);
    };
    return (sourceFile) => ts.visitEachChild(sourceFile, visit, context);
  };
}

function toDiagnostic(ts: typeof TS, d: TS.Diagnostic): CompileDiagnostic {
  let line = 0;
  let column = 0;
  let file = '';
  if (d.file && d.start !== undefined) {
    const pos = d.file.getLineAndCharacterOfPosition(d.start);
    line = pos.line + 1;
    column = pos.character + 1;
    file = d.file.fileName;
  }
  return {
    file,
    line,
    column,
    code: d.code,
    message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
    category: d.category === ts.DiagnosticCategory.Error ? 'error' : 'warning',
  };
}
