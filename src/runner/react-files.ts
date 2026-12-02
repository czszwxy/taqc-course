/**
 * React for the scripted pages of web tasks (module 52+): which type files the compiler and Monaco need, and which
 * modules a page script may import. The same lists serve vite.config.ts, the compile worker and the validator.
 */

/** Type files for `import … from 'react'` in a .tsx page script: compiler path → file under node_modules. */
export const REACT_TYPE_FILES: Record<string, string> = {
  '/node_modules/@types/react/index.d.ts': '@types/react/index.d.ts',
  '/node_modules/@types/react/global.d.ts': '@types/react/global.d.ts',
  '/node_modules/@types/react/jsx-runtime.d.ts': '@types/react/jsx-runtime.d.ts',
  '/node_modules/@types/react-dom/index.d.ts': '@types/react-dom/index.d.ts',
  '/node_modules/@types/react-dom/client.d.ts': '@types/react-dom/client.d.ts',
  '/node_modules/csstype/index.d.ts': 'csstype/index.d.ts',
};

/** Modules a page script can import; the React bundle (react-vendor.ts) puts them on `window.__qaModules`. */
export const PAGE_MODULES = ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'] as const;
