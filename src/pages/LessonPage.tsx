import { useEffect, type CSSProperties } from 'react';
import { READING_SCALES, useReadingSize } from '../app/readingSize';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { lessonPath, lessonsById, loadLessonMarkdown, neighbourLessons, taskPath, type Course, type CourseLesson } from '../content/loader';
import { useProgress } from '../features/progress/store';
import { lessonStats, taskStatus } from '../features/progress/selectors';
import { Markdown } from '../components/Markdown';
import { Empty, StatusIcon } from '../components/ui';
import { Icon, type IconName } from '../components/icons';
import { useAsync } from '../lib/useAsync';
import { formatModuleNumber } from '../lib/format';
import { LessonMenu } from '../app/LessonMenu';
import { useCourseForModule } from '../app/currentCourse';
import { useT } from '../i18n';
import { NotFound } from './NotFound';

type Tab = 'theory' | 'resources' | 'practice';

const MENU_ICON_SIZE = 16;
const RESOURCE_ICON_SIZE = 22;

export function LessonPage() {
  const { moduleSlug, lessonSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const setLast = useProgress((s) => s.setLast);
  const lesson = lessonsById.get(`${moduleSlug}/${lessonSlug}`);
  const course = useCourseForModule(lesson?.moduleSlug);
  const t = useT();
  const tab =(['theory', 'resources', 'practice'].includes(params.get('tab') ?? '') ? params.get('tab') : 'theory') as Tab;

  useEffect(() => {
    if (lesson) setLast(location.pathname + location.search, lesson.title);
  }, [lesson, location.pathname, location.search, setLast]);

  useEffect(() => {
    document.getElementById('main')?.scrollTo({ top: 0 });
  }, [lesson?.id, tab]);

  if (!lesson) return <NotFound />;
  const m = course?.modulesBySlug.get(lesson.moduleSlug);
  if (!course || !m) return <NotFound />;

  return (
    <div className="mx-auto flex max-w-6xl gap-8 px-4 py-6 lg:px-8 lg:py-8">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-6">
          <LessonMenu course={course} module={m} />
        </div>
      </aside>

      <div className="min-w-0 max-w-[50rem] flex-1">
        <details className="smooth mb-5 lg:hidden">
          <summary className="btn btn-secondary btn-sm cursor-pointer list-none">
            <Icon name="menu" size={MENU_ICON_SIZE} /> {t.module.lessonsNav}
          </summary>
          <div className="enter mt-3">
            <LessonMenu course={course} module={m} />
          </div>
        </details>

        <div className="text-xs font-bold text-muted">
          <Link to={`/module/${m.slug}`} className="hover:text-accent-fg">
            {t.common.module(formatModuleNumber(m.number))} · {m.title}
          </Link>
        </div>
        <h1 className="mt-1 font-display text-[1.75rem] font-bold leading-tight lg:text-[2rem]">{lesson.title}</h1>
        <p className="mt-1.5 text-sm text-muted">
          {lesson.summary} · <span className="whitespace-nowrap">{t.lesson.about(lesson.minutes)}</span>
        </p>

        <LessonTabs lesson={lesson} tab={tab} onChange={(next) => setParams(next === 'theory' ? {} : { tab: next })} />

        <div key={tab} className="enter mt-6">
          {tab === 'theory' && <TheoryTab lesson={lesson} onPractice={() => setParams({ tab: 'practice' })} />}
          {tab === 'resources' && <ResourcesTab lesson={lesson} />}
          {tab === 'practice' && <PracticeTab lesson={lesson} />}
        </div>

        <LessonFooter lesson={lesson} course={course} />
      </div>
    </div>
  );
}

function LessonTabs({ lesson, tab, onChange }: { lesson: CourseLesson; tab: Tab; onChange: (t: Tab) => void }) {
  const tasks = useProgress((s) => s.tasks);
  const theoryRead = useProgress((s) => s.theoryRead);
  const s = lessonStats(lesson, { tasks, theoryRead });
  const t = useT();
  // The resources count is hidden on phones: three tabs with badges are wider than a 375px screen.
  const items: { id: Tab; label: string; badge?: string; wideOnly?: boolean }[] = [
    { id: 'theory', label: t.lesson.tabs.theory, badge: s.theory ? '✓' : undefined },
    { id: 'resources', label: t.lesson.tabs.resources, badge: String(lesson.resources.length), wideOnly: true },
    { id: 'practice', label: t.lesson.tabs.practice, badge: `${s.solved}/${s.required}` },
  ];
  return (
    <div className="mt-5 flex items-end gap-1 border-b-2 border-line">
      {items.map((it) => (
        <button
          key={it.id}
          onClick={() => onChange(it.id)}
          className={`-mb-0.5 flex items-center gap-1 rounded-t-lg border-2 px-2 py-2 sm:gap-2 sm:px-3.5 text-sm font-bold transition-colors ${
            tab === it.id ? 'border-line border-b-surface bg-surface text-fg' : 'border-transparent text-muted hover:text-fg'
          }`}
        >
          {it.label}
          {it.badge && <span className={`chip ${tab === it.id ? 'chip-accent' : ''} ${it.wideOnly ? 'hidden sm:inline-flex' : ''}`}>{it.badge}</span>}
        </button>
      ))}
    </div>
  );
}

function TheoryTab({ lesson, onPractice }: { lesson: CourseLesson; onPractice: () => void }) {
  const md = useAsync(() => loadLessonMarkdown(lesson.id), [lesson.id]);
  const read = useProgress((s) => Boolean(s.theoryRead[lesson.id]));
  const setTheoryRead = useProgress((s) => s.setTheoryRead);
  const { step, setStep } = useReadingSize();
  const t = useT();

  if (md.loading) return <div className="text-sm text-muted">{t.common.loading}</div>;
  if (md.error) return <Empty>{t.lesson.loadFailed(md.error)}</Empty>;

  return (
    <div className="page px-5 py-6 sm:px-8 sm:py-8" style={{ '--read-scale': READING_SCALES[step] } as CSSProperties}>
      <div className="mb-2 flex justify-end gap-1" role="group" aria-label={t.lesson.textSize}>
        <button className="btn btn-secondary btn-sm" onClick={() => setStep(step - 1)} disabled={step === 0} aria-label={t.lesson.textSmaller} title={t.lesson.textSmaller}>
          A−
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => setStep(step + 1)} disabled={step === READING_SCALES.length - 1} aria-label={t.lesson.textBigger} title={t.lesson.textBigger}>
          A+
        </button>
      </div>
      <Markdown>{md.data ?? ''}</Markdown>
      <div className="mt-10 flex flex-wrap items-center gap-3 border-t-2 border-dashed border-line pt-6">
        <button
          className={`btn ${read ? 'btn-secondary' : 'btn-ok'}`}
          onClick={() => {
            setTheoryRead(lesson.id, !read);
            if (!read) onPractice();
          }}
        >
          {read ? t.lesson.readUndo : t.lesson.markRead}
        </button>
        {read && (
          <button className="btn btn-primary" onClick={onPractice}>
            {t.lesson.goPractice}
          </button>
        )}
      </div>
    </div>
  );
}

const KIND_ICON: Record<string, IconName> = { docs: 'docs', article: 'article', video: 'video', course: 'courses', tool: 'tool', book: 'book' };

function ResourcesTab({ lesson }: { lesson: CourseLesson }) {
  const verified = useProgress((s) => s.verifiedLinks);
  const toggleVerified = useProgress((s) => s.toggleVerified);
  const t = useT();
  if (lesson.resources.length === 0) return <Empty>{t.lesson.noResources}</Empty>;
  return (
    <div>
      <p className="mb-4 text-sm text-muted">
        {t.lesson.resourcesBefore}
        <span className="chip chip-warn">{t.lesson.needsVerification}</span>
        {t.lesson.resourcesAfter}
      </p>
      <div className="space-y-2">
        {lesson.resources.map((r) => {
          const isVerified = !r.needsVerification || verified[r.url];
          return (
            <div key={r.url} className="card flex items-start gap-3 p-4">
              <span className="mt-0.5 text-accent-fg">
                <Icon name={KIND_ICON[r.kind] ?? 'link'} size={RESOURCE_ICON_SIZE} />
              </span>
              <div className="min-w-0 flex-1">
                <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-accent-fg hover:underline">
                  {r.title} ↗
                </a>
                <div className="mt-0.5 truncate text-xs text-faint">{r.url}</div>
                {r.note && <div className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{r.note}</div>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="chip">{t.lesson.kind[r.kind] ?? r.kind}</span>
                  <span className="chip">{r.lang === 'uk' ? 'Українська' : 'English'}</span>
                  {isVerified ? <span className="chip chip-ok">{t.lesson.checked}</span> : <span className="chip chip-warn">{t.lesson.needsVerification}</span>}
                </div>
              </div>
              {r.needsVerification && (
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-muted">
                  <input type="checkbox" checked={Boolean(verified[r.url])} onChange={() => toggleVerified(r.url)} />
                  {t.lesson.iChecked}
                </label>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PracticeTab({ lesson }: { lesson: CourseLesson }) {
  const tasks = useProgress((s) => s.tasks);
  const t = useT();
  if (lesson.tasks.length === 0) return <Empty>{t.lesson.noTasks}</Empty>;
  return (
    <div className="space-y-2">
      {lesson.tasks.map((ct, i) => {
        const st = taskStatus(ct, tasks);
        const p = tasks[ct.id];
        return (
          <Link key={ct.id} to={taskPath(ct)} className="card flex items-center gap-3 px-4 py-3 transition-colors hover:border-accent/60">
            <StatusIcon status={st} size={18} />
            <span className="w-5 text-sm tabular-nums text-faint">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{ct.task.title}</div>
              <div className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-muted">
                <span className="chip">{t.taskType[ct.task.type]}</span>
                {ct.variants.length > 0 && <span className="chip">{t.lesson.similar(ct.variants.length)}</span>}
                {ct.task.optional && <span className="chip">{t.lesson.optional}</span>}
                {p && p.attempts > 0 && <span>{t.lesson.attempts(p.attempts)}</span>}
              </div>
            </div>
            <span className="text-sm text-muted">→</span>
          </Link>
        );
      })}
    </div>
  );
}

function LessonFooter({ lesson, course }: { lesson: CourseLesson; course: Course }) {
  const { prev, next } = neighbourLessons(lesson.id, course);
  return (
    <div className="mt-12 flex items-center justify-between gap-3 border-t border-line pt-5 text-sm">
      {prev ? (
        <Link to={lessonPath(prev)} className="btn btn-ghost min-w-0 whitespace-normal text-left">
          ← {prev.title}
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link to={lessonPath(next)} className="btn btn-ghost ml-auto min-w-0 whitespace-normal text-right">
          {next.title} →
        </Link>
      )}
    </div>
  );
}
