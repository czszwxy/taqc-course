import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { PLAYGROUND_PAGES } from '../playground/registry';
import { Icon } from '../components/icons';
import { useT } from '../i18n';
import { Rich } from '../i18n/Rich';

const BUG_ICON_SIZE = 14;
const TOTAL_BUGS = PLAYGROUND_PAGES.reduce((sum, p) => sum + p.bugs, 0);

export function PlaygroundIndex() {
  const t = useT();
  return (
    <div className="mx-auto max-w-4xl px-5 py-8 lg:px-8">
      {/* The pen note sits beside the title, like the greeting on the Workdesk, never above it. */}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-display text-[1.9rem] font-bold">
          Bug <span className="marker">Playground</span>
        </h1>
        <span className="hand text-[1.5rem]">{t.playground.hiding(TOTAL_BUGS, PLAYGROUND_PAGES.length)}</span>
      </div>
      <p className="mt-2 max-w-2xl text-muted">
        <Rich text={t.playground.intro} />
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {PLAYGROUND_PAGES.map((p, i) => (
          <div key={p.id} className="card rise lift bug-card flex flex-col p-5" style={{ '--i': i } as CSSProperties}>
            <div className="font-display text-lg font-bold">{p.title}</div>
            <p className="mt-1 flex-1 text-sm text-muted">{p.description}</p>
            {/* One ink bug per hidden bug, like the mini route on the profession cards. */}
            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="bug-row flex gap-0.5 text-pen" aria-hidden="true">
                {p.bugIds.map((id, j) => (
                  <span key={id} className="inline-flex" style={{ '--j': j } as CSSProperties}>
                    <Icon name="bug" size={BUG_ICON_SIZE} />
                  </span>
                ))}
              </span>
              <span className="text-xs font-bold text-muted">{t.playground.hidden(p.bugs)}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to={p.path} target="_blank" className="btn btn-primary btn-sm">
                {t.playground.newTab}
              </Link>
              <Link to={p.path} className="btn btn-secondary btn-sm">
                {t.playground.here}
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
