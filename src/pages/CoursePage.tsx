import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getCourse, lessonPath, type Course } from '../content/loader';
import { useProgress, useSettings } from '../features/progress/store';
import { courseStats, moduleStats } from '../features/progress/selectors';
import { Callout } from '../components/ui';
import { Icon, courseIconName } from '../components/icons';
import { RouteMap } from '../app/RouteMap';
import { learnPathParts } from '../app/currentCourse';
import { NotFound } from './NotFound';
import { useT, type Dict } from '../i18n';

type ProgressInput = Parameters<typeof moduleStats>[1];

const COURSE_ICON_SIZE = 26;

function heroNote(done: number, total: number, t: Dict): string {
  if (total === 0) return t.course.writing;
  if (done === 0) return t.course.startHere;
  if (done === total) return t.course.allDone;
  return t.course.keepGoing(done, total);
}

/** The last visited page, if it is a lesson or task of this course. */
function lastInCourse(course: Course, last: { path: string; title: string } | undefined): { path: string; title: string } | undefined {
  const { moduleSlug } = learnPathParts(last?.path);
  return moduleSlug && course.modulesBySlug.has(moduleSlug) ? last : undefined;
}

/** The module the learner is in: the last visited one in this course, otherwise the first unfinished one. */
function hereSlug(course: Course, data: ProgressInput, resume: { path: string } | undefined): string | undefined {
  const fromLast = learnPathParts(resume?.path).moduleSlug;
  if (fromLast) return fromLast;
  return course.modules.find((m) => m.available && moduleStats(m, data).completed < m.lessons.length)?.slug;
}

/** Course map of one profession: a route from the first module to "First job" (see RouteMap). */
export function CoursePage() {
  const { courseId } = useParams();
  const course = getCourse(courseId);
  const tasks = useProgress((s) => s.tasks);
  const theoryRead = useProgress((s) => s.theoryRead);
  const last = useProgress((s) => s.last);
  const setCurrentCourse = useSettings((s) => s.setCurrentCourse);
  const t = useT();

  useEffect(() => {
    if (course) setCurrentCourse(course.id);
  }, [course, setCurrentCourse]);

  if (!course) return <NotFound />;
  const data = { tasks, theoryRead };
  const stats = courseStats(course, data);
  const first = course.lessons[0];
  const resume = lastInCourse(course, last);
  const continueTo = resume ?? (first ? { path: lessonPath(first), title: '' } : undefined);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-8">
      <Link to="/" className="text-xs font-bold text-muted hover:text-fg">
        {t.course.allProfessions}
      </Link>
      <section className="page relative mt-3 px-6 py-7 lg:px-10 lg:py-9">
        <h1 className="flex max-w-3xl items-center gap-3 font-display text-[2rem] font-bold leading-tight lg:text-[2.6rem]">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-fg">
            <Icon name={courseIconName(course.icon)} size={COURSE_ICON_SIZE} />
          </span>
          {course.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-lg font-bold">
          <span className="marker">{course.subtitle}</span>
          <span className="hand text-[1.4rem]">{course.tagline}</span>
        </div>
        <p className="mt-3 max-w-2xl text-muted">{course.description}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {/* The note stays on the main button's line, so "← start here!" points at it, not at the next button. */}
          <div className="flex min-w-0 items-center gap-3">
            {continueTo && (
              <Link to={continueTo.path} className="btn btn-primary min-w-0 whitespace-normal text-left">
                {continueTo.title ? t.course.continueTo(continueTo.title) : t.course.start} →
              </Link>
            )}
            <span className="hand min-w-0 text-[1.4rem]">{heroNote(stats.lessonsCompleted, stats.lessonsTotal, t)}</span>
          </div>
          <Link to="/playground" className="btn btn-secondary">
            <Icon name="bug" /> Bug Playground
          </Link>
        </div>
        <dl className="mt-7 flex max-w-2xl flex-wrap gap-x-10 gap-y-3 border-t border-dashed border-line pt-5">
          <Stat label={t.course.lessonsCompleted} value={`${stats.lessonsCompleted}/${stats.lessonsTotal}`} />
          <Stat label={t.course.tasksSolved} value={`${stats.tasksSolved}/${stats.tasksTotal}`} />
          <Stat label={t.course.progress} value={`${stats.percent}%`} />
        </dl>
        {course.status !== 'available' && (
          <div className="mt-6 max-w-2xl">
            <Callout tone="warn" title={t.course.writingTitle}>
              {t.course.writingBefore}
              <b>{t.common.comingSoon}</b>
              {t.course.writingAfter}
            </Callout>
          </div>
        )}
      </section>

      <h2 className="mt-12 font-display text-2xl font-bold">
        {t.course.mapTitle}
        <span className="marker">{t.course.mapMarked}</span>
      </h2>
      <RouteMap course={course} data={data} here={hereSlug(course, data, resume)} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-display text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
