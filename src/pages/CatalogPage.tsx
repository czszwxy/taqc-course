import { lazy, Suspense, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { catalog, coursePath, type Course } from '../content/loader';
import type { CourseStatus } from '../content/schema';
import { useProgress, useSettings } from '../features/progress/store';
import { courseStats, moduleStats } from '../features/progress/selectors';
import { trackClass } from '../components/ui';
import { useCurrentCourse } from '../app/currentCourse';
import { stationState, type StationState } from '../app/RouteMap';
import { Workdesk } from '../features/workdesk/Workdesk';
import { Icon, courseIconName } from '../components/icons';
import { useT } from '../i18n';
import HERO from '../features/hero/hero.json';

type ProgressInput = Parameters<typeof courseStats>[1];

const COURSE_ICON_SIZE = 24;

// three.js is big: the 3D route is its own chunk, loaded only when the welcome hero shows.
const HeroRoute = lazy(() => import('../features/hero/HeroRoute'));

/** Waveform bars (px) and mini-route stops drawn on the hero cards, the order its parts ease in (× 120 ms). */
const { cards: CARDS, order: IN } = HERO;

/** Colour of the status stamp (the words come from the dictionary). */
const STATUS_TONE: Record<CourseStatus, string> = {
  available: 'text-ok',
  'in-progress': 'text-warn',
  planned: 'text-faint',
};

/** A module on the mini route: the same states as the stations of the course map ("you are here" is not shown). */
const ROUTE_DOT: Record<StationState, string> = {
  done: 'border-track bg-track',
  here: 'border-track bg-surface',
  started: 'border-track bg-track/35',
  ahead: 'border-track bg-surface',
  soon: 'border-dashed border-faint bg-surface',
};

/** The whole course as a short line: one dot per module and the "First job" terminal at the end. */
function MiniRoute({ course, data }: { course: Course; data: ProgressInput }) {
  return (
    <div className="relative mt-4 flex items-center justify-between gap-0.5" aria-hidden="true">
      <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-track/30" />
      {course.modules.map((m) => (
        <span key={m.slug} className={`relative h-2.5 w-2.5 shrink-0 rounded-full border-2 ${ROUTE_DOT[stationState(m, moduleStats(m, data), undefined)]}`} />
      ))}
      <span className="relative h-3.5 w-3.5 shrink-0 rounded-[3px] border-[3px] border-fg bg-surface" />
    </div>
  );
}

/** Main menu: the catalog of professions. */
export function CatalogPage() {
  const tasks = useProgress((s) => s.tasks);
  const theoryRead = useProgress((s) => s.theoryRead);
  const data = { tasks, theoryRead };
  const current = useCurrentCourse();
  // The welcome hero is always the top of the home page; once anything is done, the learner's desk follows it.
  const hasProgress = Object.keys(tasks).length > 0 || Object.keys(theoryRead).length > 0;
  const t = useT();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
      <Welcome />
      {current && hasProgress && (
        <div className="mt-10">
          <Workdesk course={current} />
        </div>
      )}

      <h2 id="professions" className="mt-12 scroll-mt-6 font-display text-2xl font-bold">
        <span className="marker">{t.catalog.professions}</span>
      </h2>
      <p className="mt-3 max-w-2xl text-sm text-muted">{t.catalog.sharedModules}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {catalog.courses.map((c, i) => (
          <CourseCard key={c.id} course={c} index={i} data={data} />
        ))}
      </div>
    </div>
  );
}

/** The top of the home page for everyone; with progress the Workdesk follows below it. */
function Welcome() {
  const t = useT();
  const language = useSettings((s) => s.language);
  const number = new Intl.NumberFormat(language);
  const professions = catalog.courses.length;
  const lessons = catalog.lessonsById.size;
  const tasks = catalog.tasksById.size;
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-stage">
        <div className="hero-object">
          <Suspense fallback={null}>
            <HeroRoute />
          </Suspense>
        </div>
        <h1 id="hero-title" className="hero-title hero-in" style={{ '--i': IN.title } as CSSProperties}>
          <span>{t.catalog.heroFrom}</span> <span>{t.catalog.heroTo}</span>
        </h1>
        <div className="hero-seal" aria-hidden="true">
          <svg viewBox="0 0 200 200">
            <defs>
              <path id="hero-seal-ring" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0" />
            </defs>
            <text fill="currentColor" fontSize="16" fontWeight="800" letterSpacing="2">
              <textPath href="#hero-seal-ring" textLength="462" lengthAdjust="spacing">
                {t.catalog.heroSeal.toUpperCase()}
              </textPath>
            </text>
          </svg>
          <span />
        </div>
      </div>
      <div className="hero-foot">
        <div className="hero-in" style={{ '--i': IN.lead } as CSSProperties}>
          <p className="hero-lead">{t.catalog.heroLead}</p>
          {/* One action here: the Bug Playground link lives in the top bar. */}
          <a href="#professions" className="hero-fill mt-4">
            {t.catalog.heroPick} <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className="proof proof-1 hero-in" style={{ '--i': IN.proofs } as CSSProperties}>
          <span className="proof-art" aria-hidden="true">
            {CARDS.stops.map((on, i) => (
              <i key={i} className={on ? 'on' : undefined} />
            ))}
          </span>
          <b>{number.format(professions)}</b>
          <span>{t.catalog.heroProfessions(professions)}</span>
        </div>
        <div className="proof proof-2 hero-in" style={{ '--i': IN.proofs + 1 } as CSSProperties}>
          <span className="proof-art wave" aria-hidden="true">
            {CARDS.wave.map((h, i) => (
              <i key={i} style={{ '--h': `${h}px` } as CSSProperties} />
            ))}
          </span>
          <b>{number.format(lessons)}</b>
          <span>{t.catalog.heroLessons(lessons)}</span>
        </div>
        <div className="proof proof-3 hero-in" style={{ '--i': IN.proofs + IN.lead } as CSSProperties}>
          <svg className="proof-art" width="96" height="40" viewBox="0 0 96 40" aria-hidden="true">
            <path d="M2 36 C 26 34, 34 26, 48 19 S 78 5, 94 3" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="48" cy="19" r="4" fill="currentColor" />
          </svg>
          <b>{number.format(tasks)}</b>
          <span>{t.catalog.heroTasks(tasks)}</span>
        </div>
      </div>
    </section>
  );
}

function CourseCard({ course, index, data }: { course: Course; index: number; data: ProgressInput }) {
  const stats = courseStats(course, data);
  const modulesReady = course.modules.filter((m) => m.available).length;
  const t = useT();
  return (
    <Link
      to={coursePath(course)}
      style={{ '--i': index } as CSSProperties}
      className={`card rise lift group flex flex-col p-5 transition-colors hover:bg-hover ${trackClass(index)}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-lg bg-track/12 text-track">
          <Icon name={courseIconName(course.icon)} size={COURSE_ICON_SIZE} />
        </span>
        <span className={`text-[0.74rem] font-extrabold uppercase leading-none tracking-[0.08em] ${STATUS_TONE[course.status]}`}>{t.catalog.status[course.status]}</span>
      </div>
      <h3 className="mt-3 font-display text-xl font-bold leading-snug group-hover:text-accent-fg">{course.title}</h3>
      <div className="text-sm font-bold text-track">{course.subtitle}</div>
      <p className="mt-2 line-clamp-4 flex-1 text-sm text-muted">{course.description}</p>
      <MiniRoute course={course} data={data} />
      <div className="mt-2 text-xs tabular-nums text-muted">
        {t.catalog.cardStats(modulesReady, course.modules.length, course.lessons.length)}
        {stats.percent > 0 && t.catalog.percentDone(stats.percent)}
      </div>
    </Link>
  );
}
