import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { DOM_LIBS, isNeededLibFile } from './src/runner/lib-files';
import { bundleFrameReact, bundleFrameRuntime, readReactTypes } from './server/frame-runtime-build';
import { PYTHON_PACKAGE_WHEELS, PYTHON_PACKAGES_DIR } from './src/runner/python-packages';
import { API_BASE, API_FIXED_BASE, mockApiMiddleware } from './server/mock-api';
import { labMiddleware } from './server/lab-runner';
import { LAB_ROUTE } from './server/lab-types';

const require = createRequire(import.meta.url);

/**
 * Fixed port: progress lives in localStorage, which is tied to http://localhost:5173.
 * A different port would look like "lost progress". The desktop launcher opens this same URL.
 */
const DEV_PORT = 5173;

/**
 * Exposes the TypeScript standard library .d.ts files (ES2022 chain) as a virtual module,
 * so the in-browser compiler works fully offline.
 */
function tsLibs(): Plugin {
  const id = 'virtual:ts-libs';
  const resolved = '\0' + id;
  return {
    name: 'qa-academy:ts-libs',
    resolveId(source) {
      return source === id ? resolved : null;
    },
    load(loadId) {
      if (loadId !== resolved) return null;
      const dir = path.join(path.dirname(require.resolve('typescript/package.json')), 'lib');
      const map = Object.fromEntries(
        fs
          .readdirSync(dir)
          .filter(isNeededLibFile)
          .map((file) => [file, fs.readFileSync(path.join(dir, file), 'utf8')]),
      );
      return `export default ${JSON.stringify(map)};`;
    },
  };
}

/**
 * The browser (DOM) type definitions for the scripts of web page tasks, as a separate virtual module: the compile
 * worker imports it lazily, so code tasks never download lib.dom.d.ts (~1.4 MB).
 */
function tsDomLibs(): Plugin {
  const id = 'virtual:ts-dom-libs';
  const resolved = '\0' + id;
  return {
    name: 'my-university:ts-dom-libs',
    resolveId(source) {
      return source === id ? resolved : null;
    },
    load(loadId) {
      if (loadId !== resolved) return null;
      const dir = path.join(path.dirname(require.resolve('typescript/package.json')), 'lib');
      const map = Object.fromEntries(DOM_LIBS.map((file) => [file, fs.readFileSync(path.join(dir, file), 'utf8')]));
      return `export default ${JSON.stringify(map)};`;
    },
  };
}

/**
 * The runtime that runs inside the sandboxed page of a scripted web task (src/runner/dom/runtime.ts), bundled by
 * esbuild into one script and exposed as a string: the page has its own origin, so it cannot load app modules.
 */
function frameRuntime(): Plugin {
  const id = 'virtual:frame-runtime';
  const resolved = '\0' + id;
  const root = path.dirname(fileURLToPath(import.meta.url));
  return {
    name: 'my-university:frame-runtime',
    resolveId(source) {
      return source === id ? resolved : null;
    },
    async load(loadId) {
      if (loadId !== resolved) return null;
      const bundle = await bundleFrameRuntime(root);
      bundle.inputs.forEach((file) => this.addWatchFile(file));
      return `export default ${JSON.stringify(bundle.code)};`;
    },
  };
}

/**
 * React's type files for the .tsx page scripts of React tasks (src/runner/react-files.ts), as a separate virtual
 * module: the compile worker and Monaco import it only when a React task opens (~1.1 MB, mostly csstype).
 */
function tsReactTypes(): Plugin {
  const id = 'virtual:ts-react-types';
  const resolved = '\0' + id;
  const root = path.dirname(fileURLToPath(import.meta.url));
  return {
    name: 'my-university:ts-react-types',
    resolveId(source) {
      return source === id ? resolved : null;
    },
    load(loadId) {
      return loadId === resolved ? `export default ${JSON.stringify(readReactTypes(root))};` : null;
    },
  };
}

/** React (development build) for the pages of React tasks, bundled by esbuild into one script string. */
function frameReact(): Plugin {
  const id = 'virtual:frame-react';
  const resolved = '\0' + id;
  const root = path.dirname(fileURLToPath(import.meta.url));
  return {
    name: 'my-university:frame-react',
    resolveId(source) {
      return source === id ? resolved : null;
    },
    async load(loadId) {
      if (loadId !== resolved) return null;
      const bundle = await bundleFrameReact(root);
      bundle.inputs.forEach((file) => this.addWatchFile(file));
      return `export default ${JSON.stringify(bundle.code)};`;
    },
  };
}

/** Real Playwright runs for the automation modules (POST /__lab/run, GET /__lab/status) — see server/lab-runner.ts. */
function playwrightLab(): Plugin {
  const root = path.dirname(fileURLToPath(import.meta.url));
  return {
    name: 'qa-academy:playwright-lab',
    configureServer(server) {
      server.middlewares.use(LAB_ROUTE, labMiddleware(root));
    },
    configurePreviewServer(server) {
      server.middlewares.use(LAB_ROUTE, labMiddleware(root));
    },
  };
}

/**
 * Pyodide (Python in WebAssembly) files the Python task worker loads from /pyodide/ — served locally, so it works offline —
 * plus the bundled package wheels from vendor/pyodide-packages (src/runner/python-packages.ts).
 */
const PYODIDE_ROUTE = '/pyodide';
const PYODIDE_FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];
const PYODIDE_TYPES: Record<string, string> = {
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.zip': 'application/zip',
  '.json': 'application/json',
  '.whl': 'application/zip',
};

function pyodideAssets(): Plugin {
  const root = path.dirname(fileURLToPath(import.meta.url));
  const pyodideDir = path.join(root, 'node_modules', 'pyodide');
  const wheelsDir = path.join(root, PYTHON_PACKAGES_DIR);
  /** Public file name → file on disk. */
  const files = new Map<string, string>([
    ...PYODIDE_FILES.map((name): [string, string] => [name, path.join(pyodideDir, name)]),
    ...PYTHON_PACKAGE_WHEELS.map((name): [string, string] => [name, path.join(wheelsDir, name)]),
  ]);
  const serve = (req: { url?: string }, res: NodeJS.WritableStream & { setHeader: (k: string, v: string) => void }, next: () => void) => {
    const requested = (req.url ?? '').split('?')[0] ?? '';
    const name = requested.startsWith('/') ? requested.slice(1) : requested;
    const file = files.get(name);
    if (file === undefined) {
      next();
      return;
    }
    res.setHeader('Content-Type', PYODIDE_TYPES[path.extname(name)] ?? 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  };
  return {
    name: 'my-university:pyodide',
    configureServer(server) {
      server.middlewares.use(PYODIDE_ROUTE, serve);
    },
    configurePreviewServer(server) {
      server.middlewares.use(PYODIDE_ROUTE, serve);
    },
    generateBundle() {
      files.forEach((file, name) => this.emitFile({ type: 'asset', fileName: `pyodide/${name}`, source: fs.readFileSync(file) }));
    },
  };
}

/** Local Gadgetly REST API (/api = with intentional bugs, /api-fixed = correct) for the HTTP & API modules. */
function mockApi(): Plugin {
  return {
    name: 'qa-academy:mock-api',
    configureServer(server) {
      server.middlewares.use(API_BASE, mockApiMiddleware(API_BASE));
      server.middlewares.use(API_FIXED_BASE, mockApiMiddleware(API_FIXED_BASE));
    },
    configurePreviewServer(server) {
      server.middlewares.use(API_BASE, mockApiMiddleware(API_BASE));
      server.middlewares.use(API_FIXED_BASE, mockApiMiddleware(API_FIXED_BASE));
    },
  };
}

export default defineConfig({
  // "/" for the local app; the GitHub Pages build sets VITE_BASE=/taqc-course/ (see .github/workflows/deploy-site.yml).
  base: process.env['VITE_BASE'] ?? '/',
  plugins: [react(), tailwindcss(), tsLibs(), tsDomLibs(), tsReactTypes(), frameRuntime(), frameReact(), mockApi(), playwrightLab(), pyodideAssets()],
  worker: {
    format: 'es',
    plugins: () => [tsLibs(), tsDomLibs(), tsReactTypes()],
  },
  // Only the app's own page: the pages of web tasks (content/**/index.html) load a main.ts that is not an app module.
  optimizeDeps: { entries: ['index.html'] },
  server: {
    port: DEV_PORT,
    strictPort: true,
    // Playwright lab runs write temporary specs and reports here — not app sources.
    watch: { ignored: ['**/lab/**'] },
  },
});
