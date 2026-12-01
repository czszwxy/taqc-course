/// <reference types="vite/client" />

declare module 'virtual:ts-libs' {
  const libs: Record<string, string>;
  export default libs;
}

/** lib.dom.d.ts and lib.dom.iterable.d.ts for the scripts of web page tasks (loaded lazily by the compile worker). */
declare module 'virtual:ts-dom-libs' {
  const libs: Record<string, string>;
  export default libs;
}

/** The runtime of the sandboxed page of a scripted web task, bundled into one script (src/runner/dom/runtime.ts). */
declare module 'virtual:frame-runtime' {
  const code: string;
  export default code;
}
