import type { SqlChallenge } from '../../content/schema';
import type { Language } from '../progress/store';
import { tr } from '../../i18n';
import type { PreviewRun, SqlCheck } from './engine';
import type { SqlWorkerRequest, SqlWorkerResponse } from './protocol';

/*
 * The learner's SQL runs in sql.worker.ts. A query that is still running after the limit (an endless WITH RECURSIVE)
 * stops the worker; the next run starts a fresh one. Before this, such a query froze the whole tab for good.
 */

/** A real task query takes milliseconds; this only catches endless ones. */
export const SQL_TIMEOUT_MS = 5000;

type Pending = (response: SqlWorkerResponse | null) => void;
/** A request without its id (Omit on each member of the union, so each kind keeps its own fields). */
type SqlJob = SqlWorkerRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;

const state: { worker: Worker | null; nextId: number } = { worker: null, nextId: 0 };
const pending = new Map<number, Pending>();

/** Answers every waiting run with null (= stopped) when the worker is stopped or could not load. */
function stopWorker(): void {
  state.worker?.terminate();
  state.worker = null;
  const waiting = [...pending.values()];
  pending.clear();
  waiting.forEach((finish) => finish(null));
}

function getWorker(): Worker {
  if (state.worker) return state.worker;
  const w = new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' });
  w.addEventListener('message', (event: MessageEvent<SqlWorkerResponse>) => pending.get(event.data.id)?.(event.data));
  w.addEventListener('error', () => stopWorker());
  state.worker = w;
  return w;
}

function call(job: SqlJob): Promise<SqlWorkerResponse | null> {
  return new Promise((resolve) => {
    const w = getWorker();
    state.nextId += 1;
    const id = state.nextId;
    const timer = window.setTimeout(stopWorker, SQL_TIMEOUT_MS);
    pending.set(id, (response) => {
      window.clearTimeout(timer);
      pending.delete(id);
      resolve(response);
    });
    w.postMessage({ ...job, id } as SqlWorkerRequest);
  });
}

/** Why a run gave no result: the engine's error, or the time limit. Shown after "SQL error: " like any SQL error. */
function stoppedReason(response: SqlWorkerResponse | null): string {
  return response?.kind === 'failed' ? response.error : tr().sql.timeout;
}

/** ▶ Run: the learner's SQL on a fresh copy of the task database (and the verify query of a change challenge). */
export async function previewSql(scripts: string[], sql: string, verify: string | undefined): Promise<PreviewRun> {
  const response = await call({ kind: 'preview', scripts, sql, verify });
  if (response?.kind === 'preview') return response.preview;
  return { outcome: { ok: false, error: stoppedReason(response) }, changed: 0, verify: null };
}

/** Check: every challenge against its model query. */
export async function checkSql(scripts: string[], challenges: SqlChallenge[], values: Record<string, string>, language: Language): Promise<Record<string, SqlCheck>> {
  const response = await call({ kind: 'check', scripts, challenges, values, language });
  if (response?.kind === 'check') return response.checks;
  const message = tr().sql.error(stoppedReason(response));
  return Object.fromEntries(challenges.map((c) => [c.id, { status: 'invalid' as const, message }]));
}
