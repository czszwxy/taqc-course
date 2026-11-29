import { useState, type FormEvent, type ReactElement } from 'react';
import { Callout } from '../../components/ui';
import { useT, type Dict } from '../../i18n';
import { connectSync, disconnectSync, syncNow, useSync } from './sync';

/** Settings section: connect this device to the progress gist, see the sync status, sync now or disconnect. */

/** Opens GitHub's "new token" page with the description and the single "gist" permission already filled in. */
const NEW_TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=my-university%20progress%20sync';
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;

export function ago(iso: string | undefined, t: Dict): string {
  if (!iso) return t.sync.notYet;
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / MS_PER_MINUTE);
  if (minutes < 1) return t.sync.justNow;
  if (minutes < MINUTES_PER_HOUR) return t.sync.minutesAgo(minutes);
  return new Date(iso).toLocaleString(t.locale);
}

export function SyncSection(): ReactElement {
  const { token, login, lastSyncedAt, status, error } = useSync();
  const t = useT();
  const [input, setInput] = useState('');
  const connected = Boolean(token);
  const busy = status === 'syncing';

  const connect = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!input.trim()) return;
    await connectSync(input);
    setInput('');
  };

  const disconnect = (): void => {
    if (confirm(t.sync.disconnectConfirm)) disconnectSync();
  };

  return (
    <section className="card mt-4 p-5">
      <h2 className="font-display text-lg font-bold">{t.sync.title}</h2>
      {connected ? (
        <>
          <p className="mt-1 text-sm text-muted">
            {t.sync.connectedBefore}
            <b className="text-fg">@{login}</b>
            {t.sync.connectedAfter}
          </p>
          <p className="mt-2 text-sm">{busy ? t.sync.syncing : t.sync.lastSync(ago(lastSyncedAt, t))}</p>
          {status === 'error' && error && (
            <div className="mt-3">
              <Callout tone="bad">{error}</Callout>
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => void syncNow()} disabled={busy}>
              {t.sync.syncNow}
            </button>
            <button className="btn btn-ghost" onClick={disconnect}>
              {t.sync.disconnect}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">{t.sync.intro}</p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm">
            <li>
              {t.sync.step1Open}
              <a className="text-accent-fg underline" href={NEW_TOKEN_URL} target="_blank" rel="noopener noreferrer">
                {t.sync.step1Link}
              </a>
              {t.sync.step1Middle}
              <b>gist</b>
              {t.sync.step1After}
            </li>
            <li>
              {t.sync.step2Press}
              <b>Generate token</b>
              {t.sync.step2Middle}
              <code>ghp_</code>
              {t.sync.step2After}
            </li>
            <li>{t.sync.step3}</li>
          </ol>
          <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => void connect(e)}>
            <input
              type="password"
              className="input min-w-0 flex-1"
              placeholder="ghp_…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-label={t.sync.tokenLabel}
            />
            <button className="btn btn-primary" type="submit" disabled={busy || !input.trim()}>
              {busy ? t.sync.connecting : t.sync.connect}
            </button>
          </form>
          {status === 'error' && error && (
            <div className="mt-3">
              <Callout tone="bad">{error}</Callout>
            </div>
          )}
          <p className="mt-3 text-xs text-faint">{t.sync.tokenNote}</p>
        </>
      )}
    </section>
  );
}
