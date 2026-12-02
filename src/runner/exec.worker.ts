import { isolationError } from './isolate-worker';
import { executeModules, type ExecRequest } from './harness';

self.onmessage = async (e: MessageEvent<ExecRequest>) => {
  const out = isolationError ? { results: [], logs: [], runtimeError: isolationError } : await executeModules(e.data);
  self.postMessage(out);
};
