import type { SqlChallenge } from '../../content/schema';
import type { Language } from '../progress/store';
import type { PreviewRun, SqlCheck } from './engine';

/** Messages between the SQL task view (run.ts) and sql.worker.ts. */
export type SqlWorkerRequest =
  | { id: number; kind: 'preview'; scripts: string[]; sql: string; verify: string | undefined }
  | { id: number; kind: 'check'; scripts: string[]; challenges: SqlChallenge[]; values: Record<string, string>; language: Language };

export type SqlWorkerResponse =
  | { id: number; kind: 'preview'; preview: PreviewRun }
  | { id: number; kind: 'check'; checks: Record<string, SqlCheck> }
  | { id: number; kind: 'failed'; error: string };
