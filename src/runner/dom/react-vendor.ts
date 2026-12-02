import * as React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactDOMClient from 'react-dom/client';
import * as JsxRuntime from 'react/jsx-runtime';
import type { PAGE_MODULES } from '../react-files';

/**
 * React inside the sandboxed page of a React task (module 52+), bundled by server/frame-runtime-build.ts as a
 * development build, so the learner sees React's own warnings (a list without keys…) in the Console panel.
 * The compiled page script imports these through the `require` its wrapper gets (web-page.ts → wrapScript).
 */
declare global {
  interface Window {
    __qaModules?: Record<(typeof PAGE_MODULES)[number], unknown>;
  }
}

window.__qaModules = { react: React, 'react-dom': ReactDOM, 'react-dom/client': ReactDOMClient, 'react/jsx-runtime': JsxRuntime };
