/**
 * The browser's own timers, taken before the runtime puts the fake clock on `window` (Check mode). esbuild's `inject`
 * (server/frame-runtime-build.ts) makes every `setTimeout` / `clearTimeout` in the runtime bundle use these — the test
 * harness's per-test timeout, the fake API's waits — so only the learner's script runs on the fake clock.
 */
export const setTimeout = window.setTimeout.bind(window);
export const clearTimeout = window.clearTimeout.bind(window);
