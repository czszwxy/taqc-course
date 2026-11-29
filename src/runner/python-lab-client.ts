import { LAB_ROUTE, type LabPythonJob, type LabPythonResponse, type LabStatus } from '../../server/lab-types';
import { IS_STATIC_SITE } from '../site';
import { tr } from '../i18n';
import type { PythonRunResult } from './python-protocol';

/**
 * Python tasks with `"runtime": "lab"` (FastAPI, Django) run in the lab venv on the learner's computer,
 * through the dev server (server/lab-python-tasks.ts). On the website there is no lab.
 */

/** Messages are read when they are needed, in the interface language of that moment. */
const siteMessage = (): string => tr().lab.pythonSite;

const notAvailable = (): string => tr().lab.pythonOffline;

export async function fetchPythonLabStatus(): Promise<LabStatus> {
  if (IS_STATIC_SITE) return { ready: false, message: siteMessage() };
  try {
    const res = await fetch(`${LAB_ROUTE}/python/status`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as LabStatus) : { ready: false, message: notAvailable() };
  } catch {
    return { ready: false, message: notAvailable() };
  }
}

const unavailable = (jobs: readonly LabPythonJob[], message: string): PythonRunResult[] =>
  jobs.map(() => ({ error: null, tests: [], stdout: '', unavailable: message }));

/** Runs the jobs in the lab venv (a few at a time on the server); one result per job, in order. */
export async function runPythonLabJobs(jobs: readonly LabPythonJob[]): Promise<PythonRunResult[]> {
  if (IS_STATIC_SITE) return unavailable(jobs, siteMessage());
  try {
    const res = await fetch(`${LAB_ROUTE}/python/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobs }),
    });
    const body = (await res.json()) as LabPythonResponse;
    return body.ok ? body.results : unavailable(jobs, body.message);
  } catch (e) {
    return unavailable(jobs, `${notAvailable()} (${e instanceof Error ? e.message : String(e)})`);
  }
}
