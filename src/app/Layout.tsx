import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { catalog } from '../content/loader';
import { useProgress, useSettings } from '../features/progress/store';
import { courseStats } from '../features/progress/selectors';
import { useAutoSync, useSync } from '../features/sync/sync';
import { useAccount, useAccountSync } from '../features/account/accountSync';
import { ACCOUNTS_ENABLED } from '../features/account/client';
import { LANGUAGES, LANGUAGE_SHORTCUT, useLanguageShortcut, useT } from '../i18n';
import { useCurrentCourse } from './currentCourse';
import { Icon } from '../components/icons';
import { switchTheme } from './theme';
import { useOtherTabs } from './otherTabs';
import { useDailyGoal } from '../features/workdesk/goal';
import { useReadingSize } from './readingSize';
import { SiteFooter } from './SiteFooter';

const MAX_SHOWN_ERRORS = 8;
/** Routes that belong to one course: only there the top bar shows that course's lesson counter. */
const COURSE_ROUTE_PREFIXES = ['/course/', '/module/', '/learn/'];
/** Path parts of a task page: learn / module / lesson / task. */
const TASK_PATH_PARTS = 4;
const LESSON_PATH_PARTS = 3;
const ICON_SIZE = 18;

function navClass({ isActive }: { isActive: boolean }): string {
  const state = isActive ? 'bg-highlight text-highlight-fg' : 'text-muted hover:bg-hover hover:text-fg';
  return `inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-bold transition-colors sm:px-2.5 ${state}`;
}

/** On phones the logo is the way home: the Professions link is the same link and the bar is full at 375px. */
/** EN / УК: one click on the wanted language; Alt+M (useLanguageShortcut) toggles from anywhere. */
function LanguageSwitch() {
  const t = useT();
  const language = useSettings((s) => s.language);
  const setLanguage = useSettings((s) => s.setLanguage);
  return (
    <div role="group" aria-label={t.layout.language} className="flex shrink-0 rounded-md border border-line p-0.5 text-xs font-bold sm:mr-1">
      {LANGUAGES.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          aria-pressed={language === l.id}
          title={`${l.title} (${LANGUAGE_SHORTCUT})`}
          onClick={() => setLanguage(l.id)}
          className={`rounded px-1 py-1 leading-none transition-colors sm:px-1.5 ${language === l.id ? 'bg-highlight text-highlight-fg' : 'text-muted hover:text-fg'}`}
        >
          <span aria-hidden="true">{l.code}</span>
          <span className="sr-only">{l.name}</span>
        </button>
      ))}
    </div>
  );
}

/** Every store saved in localStorage: when another tab saves one, this tab takes its copy (otherTabs.ts). */
const PERSISTED_STORES = [useProgress, useSettings, useAccount, useSync, useDailyGoal, useReadingSize];

/** App chrome: a top bar (no sidebar). Lesson pages add their own module menu. */
export function Layout() {
  const t = useT();
  const theme = useSettings((s) => s.theme);
  const tasks = useProgress((s) => s.tasks);
  const theoryRead = useProgress((s) => s.theoryRead);
  const current = useCurrentCourse();
  const { pathname, search } = useLocation();
  const inCourse = COURSE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const stats = current && inCourse ? courseStats(current, { tasks, theoryRead }) : undefined;
  useOtherTabs(PERSISTED_STORES);
  useAutoSync();
  useAccountSync();
  useLanguageShortcut();
  const login = useAccount((s) => s.user?.login);
  const accountFailed = useAccount((s) => s.status === 'error' && Boolean(s.user));
  const syncFailed = useSync((s) => s.status === 'error' && Boolean(s.token));
  // Task pages fill the window: the bar spans it too, and the grid stays out from under the task text.
  const learnParts = pathname.startsWith('/learn/') ? pathname.split('/').filter(Boolean).length : 0;
  const onTask = learnParts === TASK_PATH_PARTS;
  // The theory tab is the lesson page without ?tab= (or ?tab=theory): only there the bar shows how far you have read.
  const onTheory = learnParts === LESSON_PATH_PARTS && [null, 'theory'].includes(new URLSearchParams(search).get('tab'));

  return (
    <div className="app flex h-full flex-col">
      <header className="second relative shrink-0 border-b-2 border-line bg-surface">
        {onTheory && <div className="reading-progress" aria-hidden="true" />}
        <div className={`mx-auto flex h-14 items-center gap-1 ${onTask ? 'px-3 sm:px-5 lg:px-6' : 'max-w-6xl px-3 sm:px-4 lg:px-8'}`}>
          {/* The logo is the way to the professions (the home page): no separate Professions link next to it. */}
          <Link
            to="/"
            className="mr-1 shrink-0 font-display text-[1.1rem] font-bold leading-none sm:mr-4 sm:text-[1.25rem]"
            aria-label={t.layout.home}
            title={t.layout.allProfessions}
          >
            my-<span className="marker">university</span>
          </Link>
          <nav className="flex min-w-0 items-center gap-1" aria-label={t.layout.mainNav}>
            <NavLink to="/playground" className={navClass} title="Bug Playground">
              <Icon name="bug" size={ICON_SIZE} />
              <span className="hidden md:inline">Bug Playground</span>
            </NavLink>
          </nav>
          <div className="flex-1" />
          {stats && (
            <span className="mr-2 hidden text-sm text-muted lg:inline" title={t.layout.lessonsTitle(current?.title ?? '')}>
              <span className="font-bold tabular-nums text-fg">
                {stats.lessonsCompleted}/{stats.lessonsTotal}
              </span>{' '}
              {t.layout.lessons}
            </span>
          )}
          <LanguageSwitch />
          {/* Says the new language after a switch (a shortcut press changes nothing a screen reader would notice otherwise). */}
          <span className="sr-only" aria-live="polite">
            {t.languageNow}
          </span>
          <button
            className="btn btn-ghost btn-sm max-sm:px-2"
            onClick={(e) => switchTheme(theme === 'dark' ? 'light' : 'dark', e.currentTarget)}
            aria-label={t.layout.toggleTheme}
            title={theme === 'dark' ? t.layout.toLight : t.layout.toDark}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={ICON_SIZE} />
          </button>
          {ACCOUNTS_ENABLED && (
            <NavLink
              to="/account"
              className={navClass}
              aria-label={login ? t.layout.accountOf(login) : t.layout.signIn}
              title={accountFailed ? t.layout.accountProblem : t.layout.yourAccount}
            >
              <span className="relative block">
                <Icon name="user" size={ICON_SIZE} />
                {accountFailed && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-bad" aria-hidden="true" />}
              </span>
              <span className="hidden max-w-[10rem] truncate sm:inline">{login ?? t.layout.signIn}</span>
            </NavLink>
          )}
          <NavLink to="/settings" className={navClass} aria-label={t.layout.settings} title={syncFailed ? t.layout.syncProblem : t.layout.settingsTitle}>
            <span className="relative block">
              <Icon name="settings" size={ICON_SIZE} />
              {syncFailed && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-bad" aria-hidden="true" />}
            </span>
          </NavLink>
        </div>
      </header>

      {catalog.errors.length > 0 && (
        <div className="border-b border-bad/30 bg-bad-soft px-4 py-2 text-xs text-bad">
          <strong>{t.layout.contentErrors(catalog.errors.length)}</strong>
          <ul className="mt-1 list-disc pl-5">
            {catalog.errors.slice(0, MAX_SHOWN_ERRORS).map((e) => (
              <li key={e} className="font-mono">
                {e}
              </li>
            ))}
          </ul>
        </div>
      )}

      <main
        id="main"
        className={`scroll-thin min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-none ${onTask ? 'bg-canvas' : 'flex flex-col'}`}
      >
        {/* A new page fades up into place (.route-enter); keyed by path, so changing tabs or ?v= does not replay it. */}
        <div key={pathname} className={`route-enter ${onTask ? 'h-full' : 'flex-1'}`}>
          <Outlet />
        </div>
        {!onTask && <SiteFooter />}
      </main>
    </div>
  );
}
