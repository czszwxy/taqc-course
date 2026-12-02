/// <reference lib="webworker" />

/**
 * Imported first by the workers that run a learner's code (exec.worker.ts, python.worker.ts). They share the app's
 * origin, so the code could reach what the app keeps there — supabase-js, for one, posts the signed-in session on a
 * BroadcastChannel named after its storage key. The workers never need these APIs, so they are removed before any
 * code runs (Pyodide's `js` module reads this same global object).
 */
export const SHARED_ORIGIN_APIS = ['BroadcastChannel', 'indexedDB', 'caches', 'Worker', 'SharedWorker'] as const;

/** Deletes `name` from the object and every prototype above it (an attribute may live on either). */
function removeFrom(target: object | null, name: string): void {
  if (target === null) return;
  Reflect.deleteProperty(target, name);
  removeFrom(Object.getPrototypeOf(target) as object | null, name);
}

SHARED_ORIGIN_APIS.forEach((name) => removeFrom(globalThis, name));

const leftover = SHARED_ORIGIN_APIS.filter((name) => name in globalThis);

/** Set when this browser kept one of the APIs: the worker then refuses to run code (fail closed). */
export const isolationError: string | null =
  leftover.length > 0 ? `This browser cannot run task code safely (${leftover.join(', ')} could not be switched off).` : null;
