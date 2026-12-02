import { expect, test, type Page } from '@playwright/test';

/**
 * Code a learner runs (TypeScript and Python tasks) lives in workers of the app's origin. It must not reach what the
 * app keeps there: supabase-js posts the signed-in session on a BroadcastChannel (src/runner/isolate-worker.ts).
 * The code comes in as a saved draft, like a draft from an imported progress file would.
 */

/** The first run in a dev server loads the compiler or Python cold, and Vite may reload the page once meanwhile. */
const ONE_RUN_MS = 25_000;
const ALL_RUNS_MS = 100_000;
test.describe.configure({ timeout: ALL_RUNS_MS + ONE_RUN_MS });
const TS_TASK = { path: '/learn/11-ts-basics/01-js-and-ts/03-console-log', id: '11-ts-basics/01-js-and-ts/03-console-log' };
const PY_TASK = { path: '/learn/21-python-basics/01-first-program/02-print-report', id: '21-python-basics/01-first-program/02-print-report' };

const TS_PROBE = `const g = globalThis as unknown as Record<string, unknown>;
const names = ['BroadcastChannel', 'indexedDB', 'caches', 'Worker', 'SharedWorker'];
console.log('reachable:' + names.filter((n) => typeof g[n] !== 'undefined').join(',') + ':fetch=' + typeof g['fetch']);
export function logSteps(): void {}
`;

const PY_PROBE = `import js
names = ["BroadcastChannel", "indexedDB", "caches", "Worker", "SharedWorker"]
print("reachable:" + ",".join(n for n in names if hasattr(js, n)) + ":fetch=" + str(hasattr(js, "fetch")))
`;

/** Opens the task with `code` as its saved draft and presses Run until `expected` is printed (a reload eats a click). */
async function runDraft(page: Page, task: { path: string; id: string }, code: string, expected: string): Promise<void> {
  await page.addInitScript(
    ({ id, draft }) => {
      const progress = { tasks: {}, drafts: { [id]: draft }, draftTimes: {}, theoryRead: {}, verifiedLinks: {}, undone: {} };
      localStorage.setItem('my-university:progress', JSON.stringify({ state: progress, version: 1 }));
    },
    { id: task.id, draft: code },
  );
  await page.goto(task.path);
  await expect(async () => {
    await page.getByRole('button', { name: '▶ Run', exact: true }).click();
    await expect(page.getByText(expected)).toBeVisible({ timeout: ONE_RUN_MS });
  }).toPass({ timeout: ALL_RUNS_MS });
}

test('TypeScript task code cannot reach the app origin’s channels and storage', async ({ page }) => {
  await runDraft(page, TS_TASK, TS_PROBE, 'reachable::fetch=function');
});

test('Python task code cannot reach the app origin’s channels and storage', async ({ page }) => {
  await runDraft(page, PY_TASK, PY_PROBE, 'reachable::fetch=True');
});
