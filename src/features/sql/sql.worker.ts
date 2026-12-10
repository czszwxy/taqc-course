/// <reference lib="webworker" />
import { checkSqlChallenge, runPreview } from './engine';
import { loadSqlJs } from './load';
import { en } from '../../i18n/en';
import { uk } from '../../i18n/uk';
import type { SqlWorkerRequest, SqlWorkerResponse } from './protocol';

/*
 * Runs the learner's SQL off the page: an endless query (WITH RECURSIVE without a limit) cannot freeze the tab, because
 * the page stops this worker after the time limit (run.ts). sql.js itself cannot be interrupted (audit 2026-12-11).
 */

const DICTIONARIES = { en, uk };

function post(message: SqlWorkerResponse): void {
  self.postMessage(message);
}

self.onmessage = async (event: MessageEvent<SqlWorkerRequest>) => {
  const job = event.data;
  try {
    const SQL = await loadSqlJs();
    if (job.kind === 'preview') {
      post({ id: job.id, kind: 'preview', preview: runPreview(SQL, job.scripts, job.sql, job.verify) });
      return;
    }
    const texts = DICTIONARIES[job.language].sql;
    const checks = Object.fromEntries(job.challenges.map((c) => [c.id, checkSqlChallenge(SQL, job.scripts, c, job.values[c.id] ?? '', texts)]));
    post({ id: job.id, kind: 'check', checks });
  } catch (err) {
    post({ id: job.id, kind: 'failed', error: String(err) });
  }
};
