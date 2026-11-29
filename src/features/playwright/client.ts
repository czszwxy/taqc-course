import { LAB_ROUTE, type LabLanguage, type LabRunResult, type LabStatus } from '../../../server/lab-types';
import { IS_STATIC_SITE } from '../../site';
import { tr } from '../../i18n';

/** Talks to the Playwright lab runner mounted in the local dev server (server/lab-runner.ts). */

/** Messages are read when they are needed, in the interface language of that moment. */
const notAvailable = (): LabStatus => ({ ready: false, message: tr().lab.playwrightOffline });

/** On the website there is no lab: Playwright needs the course running on the learner's computer. */
const siteMessage = (): string => tr().lab.playwrightSite;

export async function fetchLabStatus(language: LabLanguage = 'typescript'): Promise<LabStatus> {
  if (IS_STATIC_SITE) return { ready: false, message: siteMessage() };
  try {
    const res = await fetch(`${LAB_ROUTE}/status?language=${language}`, { cache: 'no-store' });
    return res.ok ? ((await res.json()) as LabStatus) : notAvailable();
  } catch {
    return notAvailable();
  }
}

/** Runs the spec on the correct page and, for each bug id, on the page with only that bug turned on. */
export async function runInLab(code: string, bugs: string[], language: LabLanguage = 'typescript'): Promise<LabRunResult> {
  if (IS_STATIC_SITE) return { ok: false, reason: 'error', message: siteMessage() };
  try {
    const res = await fetch(`${LAB_ROUTE}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, bugs, language }),
    });
    return (await res.json()) as LabRunResult;
  } catch (e) {
    return { ok: false, reason: 'error', message: `${notAvailable().message} (${e instanceof Error ? e.message : String(e)})` };
  }
}
