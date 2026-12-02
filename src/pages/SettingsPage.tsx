import { useRef, useState } from 'react';
import { catalog } from '../content/loader';
import { useCurrentCourse } from '../app/currentCourse';
import { snapshotProgress, useProgress, useSettings, type EditorMode } from '../features/progress/store';
import { courseStats } from '../features/progress/selectors';
import { MAX_IMPORT_BYTES, parseProgress } from '../features/progress/importFile';
import { Callout } from '../components/ui';
import { Icon, type IconName } from '../components/icons';
import { switchTheme } from '../app/theme';
import { SyncSection } from '../features/sync/SyncSection';
import { isSyncConnected, syncNow } from '../features/sync/sync';
import { accountSyncNow, isSignedIn, useAccount } from '../features/account/accountSync';
import { ACCOUNTS_ENABLED } from '../features/account/client';
import { LANGUAGES, LANGUAGE_SHORTCUT, useT, type Dict } from '../i18n';
import { Link } from 'react-router-dom';

/** Progress files carry the app id; files exported before the rename say qa-academy. */
const APP_ID = 'my-university';
const IMPORTABLE_APPS = new Set([APP_ID, 'qa-academy']);
const JSON_INDENT = 2;
/** Length of the date part of an ISO timestamp: "2026-11-12". */
const ISO_DATE_LENGTH = 10;

const EDITOR_MODES: { mode: EditorMode; icon: IconName }[] = [
  { mode: 'auto', icon: 'auto' },
  { mode: 'full', icon: 'desktop' },
  { mode: 'simple', icon: 'phone' },
];

/** Where progress lives, in the words of the "Your progress" section. */
function progressStorageNote(signedIn: boolean, t: Dict): string {
  if (signedIn) return t.settings.storedInAccount;
  return t.settings.storedHere + (ACCOUNTS_ENABLED ? t.settings.orAccount : '');
}

export function SettingsPage() {
  const { theme, editorMode, setEditorMode, language, setLanguage } = useSettings();
  const t = useT();
  const tasks = useProgress((s) => s.tasks);
  const theoryRead = useProgress((s) => s.theoryRead);
  const importData = useProgress((s) => s.importData);
  const reset = useProgress((s) => s.reset);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const current = useCurrentCourse();
  const signedInAs = useAccount((s) => (ACCOUNTS_ENABLED ? s.user?.login : undefined));
  const progressNote = progressStorageNote(Boolean(signedInAs), t);
  const stats = current ? courseStats(current, { tasks, theoryRead }) : undefined;
  const availableModules = new Set(catalog.courses.flatMap((c) => c.modules.filter((m) => m.available).map((m) => m.slug))).size;

  const exportProgress = () => {
    const blob = new Blob([JSON.stringify({ app: APP_ID, version: 1, exportedAt: new Date().toISOString(), data: snapshotProgress() }, null, JSON_INDENT)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-university-progress-${new Date().toISOString().slice(0, ISO_DATE_LENGTH)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImport = async (file: File) => {
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error(t.settings.notProgressFile);
      const parsed = JSON.parse(await file.text()) as { app?: string; data?: unknown };
      const data = IMPORTABLE_APPS.has(parsed.app ?? '') ? parseProgress(parsed.data) : null;
      if (!data) throw new Error(t.settings.notProgressFile);
      const synced = isSyncConnected() || isSignedIn();
      if (!confirm(synced ? t.settings.importSynced : t.settings.importConfirm)) return;
      importData(data);
      if (synced) {
        void syncNow('replace');
        void accountSyncNow('replace');
      }
      setMessage({ tone: 'ok', text: t.settings.imported });
    } catch (e) {
      setMessage({ tone: 'bad', text: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-8 lg:px-8">
      <h1 className="font-display text-[1.9rem] font-bold">{t.settings.title}</h1>

      <section className="card mt-6 p-5">
        <h2 className="font-display text-lg font-bold">{t.settings.appearance}</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['dark', 'light'] as const).map((th) => (
            <button key={th} className={`btn ${theme === th ? 'btn-primary' : 'btn-secondary'}`} onClick={(e) => switchTheme(th, e.currentTarget)}>
              <Icon name={th === 'dark' ? 'moon' : 'sun'} /> {th === 'dark' ? t.settings.dark : t.settings.light}
            </button>
          ))}
        </div>
      </section>

      <section className="card mt-4 p-5">
        <h2 className="font-display text-lg font-bold">{t.settings.language}</h2>
        <p className="mt-1 text-sm text-muted">{t.settings.languageText}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {LANGUAGES.map((l) => (
            <button key={l.id} lang={l.id} aria-pressed={language === l.id} className={`btn ${language === l.id ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setLanguage(l.id)}>
              {l.name}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">
          {t.settings.shortcutBefore}
          <kbd className="rounded border border-line bg-sunken px-1.5 py-0.5 font-mono text-xs text-fg">{LANGUAGE_SHORTCUT}</kbd>
          {t.settings.shortcutAfter}
        </p>
      </section>

      <section className="card mt-4 p-5">
        <h2 className="font-display text-lg font-bold">{t.settings.editor}</h2>
        <p className="mt-1 text-sm text-muted">{t.settings.editorText}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {EDITOR_MODES.map(({ mode, icon }) => (
            <button key={mode} className={`btn ${editorMode === mode ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setEditorMode(mode)}>
              <Icon name={icon} /> {t.settings.editorModes[mode]}
            </button>
          ))}
        </div>
      </section>

      {signedInAs ? (
        <section className="card mt-4 p-5">
          <h2 className="font-display text-lg font-bold">{t.settings.syncTitle}</h2>
          <p className="mt-1 text-sm text-muted">
            {t.settings.signedInBefore}
            <b className="text-fg">{signedInAs}</b>
            {t.settings.signedInAfter}
            <Link to="/account" className="text-accent-fg underline">
              {t.settings.openAccount}
            </Link>
          </p>
        </section>
      ) : (
        <SyncSection />
      )}

      <section className="card mt-4 p-5">
        <h2 className="font-display text-lg font-bold">{t.settings.progress}</h2>
        <p className="mt-1 text-sm text-muted">
          {current && stats && (
            <>
              {current.title} ({current.subtitle}): {t.settings.courseLine(stats.lessonsCompleted, stats.lessonsTotal, stats.tasksSolved, stats.tasksTotal)}
            </>
          )}
          {progressNote}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={exportProgress}>
            <Icon name="download" /> {t.settings.export}
          </button>
          <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" /> {t.settings.import}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImport(f);
              // Lets the same file be chosen again after an import (the input keeps its last value otherwise).
              if (fileRef.current) fileRef.current.value = '';
            }}
          />
          <button
            className="btn btn-ghost text-bad"
            onClick={() => {
              const synced = isSyncConnected() || isSignedIn();
              const warning = synced ? t.settings.resetSynced : '';
              if (confirm(t.settings.resetConfirm + warning)) {
                reset();
                if (synced) {
                  void syncNow('replace');
                  void accountSyncNow('replace');
                }
                setMessage({ tone: 'ok', text: t.settings.resetDone });
              }
            }}
          >
            {t.settings.reset}
          </button>
        </div>
        {message && (
          <div className="mt-4">
            <Callout tone={message.tone}>{message.text}</Callout>
          </div>
        )}
      </section>

      <section className="card mt-4 p-5">
        <h2 className="font-display text-lg font-bold">{t.settings.contentStatus}</h2>
        <p className="mt-1 text-sm text-muted">{t.settings.contentLine(catalog.courses.length, availableModules, catalog.lessonsById.size, catalog.tasksById.size)}</p>
        {catalog.errors.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 font-mono text-xs text-bad">
            {catalog.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-ok">{t.settings.contentValid}</p>
        )}
      </section>
    </div>
  );
}
