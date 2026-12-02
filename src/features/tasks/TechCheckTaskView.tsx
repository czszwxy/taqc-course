import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { TechCheckQuestion, TechCheckTask } from '../../content/schema';
import type { Course } from '../../content/loader';
import { useCourseForModule } from '../../app/currentCourse';
import { useProgress } from '../progress/store';
import { Markdown } from '../../components/Markdown';
import { Callout } from '../../components/ui';
import { CopyButton, CopyForReview, HintsPanel, NextActions } from './shared';
import {
  claudePrompt,
  drawSession,
  mentorSheet,
  questionPool,
  questionScore,
  reviewBundle,
  sessionScore,
  toPercent,
  topicLabel,
  topicResults,
  topicSlugs,
  type Notes,
  type Ticks,
} from './techCheck';
import type { TaskViewProps } from './types';
import { useT } from '../../i18n';
import { TextIcon } from '../../components/icons';
import { Rich } from '../../i18n/Rich';

type Phase = 'intro' | 'asking' | 'reveal' | 'results';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const CLOCK_DIGITS = 2;

function formatClock(seconds: number): string {
  const abs = Math.abs(seconds);
  const clock = `${Math.floor(abs / SECONDS_PER_MINUTE)}:${String(abs % SECONDS_PER_MINUTE).padStart(CLOCK_DIGITS, '0')}`;
  return seconds < 0 ? `+${clock}` : clock;
}

/** Seconds left for the current question; goes negative when the time is over. Restarts when `questionKey` changes. */
function useCountdown(running: boolean, questionKey: string, total: number): number {
  const [state, setState] = useState({ key: questionKey, left: total });
  const left = state.key === questionKey ? state.left : total;
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(
      () => setState((prev) => ({ key: questionKey, left: (prev.key === questionKey ? prev.left : total) - 1 })),
      MS_PER_SECOND,
    );
    return () => clearInterval(timer);
  }, [running, questionKey, total]);
  return left;
}

const scrollToTop = () => document.getElementById('main')?.scrollTo({ top: 0, behavior: 'smooth' });

function FollowUp({ followUp }: { followUp: NonNullable<TechCheckQuestion['followUp']> }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  return (
    <div className="mt-4 rounded-xl border border-line bg-sunken px-4 py-3">
      <div className="hand text-pen">{t.techCheck.followUp}</div>
      <Markdown compact>{followUp.question}</Markdown>
      <p className="mt-1 text-xs text-muted">{t.techCheck.followUpNote}</p>
      {open ? (
        <div className="mt-2 border-t border-line pt-2">
          <Markdown compact>{followUp.answer}</Markdown>
        </div>
      ) : (
        <button className="btn btn-secondary btn-sm mt-2" onClick={() => setOpen(true)}>
          {t.techCheck.showAnswer}
        </button>
      )}
    </div>
  );
}

function KeyPoints({ q, said, onToggle }: { q: TechCheckQuestion; said: number[]; onToggle: (i: number) => void }) {
  const t = useT();
  return (
    <div className="mt-4">
      <div className="text-sm font-semibold">{t.techCheck.tick}</div>
      <ul className="mt-2 space-y-1.5">
        {q.keyPoints.map((point, i) => (
          <li key={i}>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-accent/50">
              <input type="checkbox" className="mt-1" checked={said.includes(i)} onChange={() => onToggle(i)} />
              <Markdown compact className="min-w-0 flex-1 [&_p]:my-0">
                {point}
              </Markdown>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-1.5 text-xs text-muted">
        {t.techCheck.thisAnswer(said.length, q.keyPoints.length)}
      </div>
    </div>
  );
}

function ScoreBar({ share }: { share: number }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-sunken">
      <div className="h-full rounded-full bg-accent" style={{ width: `${toPercent(share)}%` }} />
    </div>
  );
}

function TopicTable({ questions, ticks, course, passScore }: { questions: TechCheckQuestion[]; ticks: Ticks; course: Course | undefined; passScore: number }) {
  const t = useT();
  return (
    <div className="card p-5">
      <div className="text-sm font-semibold">{t.techCheck.byTopic}</div>
      <ul className="mt-3 space-y-3">
        {topicResults(questions, ticks, course).map((topic) => (
          <li key={topic.slug}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <Link to={`/module/${topic.slug}`} className="min-w-0 hover:text-accent-fg">
                {topic.label}
              </Link>
              <span className="flex items-center gap-2">
                {topic.score < passScore && <span className="chip chip-warn">{t.techCheck.revisit}</span>}
                <span className="tabular-nums text-muted">
                  {t.techCheck.topicLine(toPercent(topic.score), topic.count)}
                </span>
              </span>
            </div>
            <div className="mt-1.5">
              <ScoreBar share={topic.score} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function QuestionReview({ questions, ticks, notes }: { questions: TechCheckQuestion[]; ticks: Ticks; notes: Notes }) {
  const t = useT();
  return (
    <div className="card p-5">
      <div className="text-sm font-semibold">{t.techCheck.yourAnswers}</div>
      <ol className="mt-3 space-y-4">
        {questions.map((q, n) => {
          const said = ticks[q.id] ?? [];
          return (
            <li key={q.id} className="border-t border-line pt-3 first:border-t-0 first:pt-0">
              <div className="flex items-start justify-between gap-3">
                <Markdown compact className="min-w-0 flex-1 font-semibold">
                  {`${n + 1}. ${q.question}`}
                </Markdown>
                <span className="chip tabular-nums">{toPercent(questionScore(q, ticks))}%</span>
              </div>
              {notes[q.id]?.trim() && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{t.techCheck.notes(notes[q.id] ?? "")}</p>}
              <ul className="mt-2 space-y-1 text-sm">
                {q.keyPoints.map((p, i) => (
                  <li key={i} className={`flex gap-2 ${said.includes(i) ? 'text-ok' : 'text-bad'}`}>
                    <span>{said.includes(i) ? '✓' : '✗'}</span>
                    <Markdown compact className="min-w-0 flex-1 text-fg [&_p]:my-0">
                      {p}
                    </Markdown>
                  </li>
                ))}
              </ul>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-muted hover:text-fg">{t.techCheck.modelAnswer}</summary>
                <div className="mt-1 rounded-lg bg-sunken px-3 py-2">
                  <Markdown compact>{q.answer}</Markdown>
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function TechCheckTaskView({ ct, seed, header, onSimilar, next }: TaskViewProps) {
  const task = ct.task as TechCheckTask;
  const course = useCourseForModule(ct.moduleSlug);
  const recordAttempt = useProgress((s) => s.recordAttempt);
  const pool = useMemo(() => questionPool(task, course), [task, course]);
  const session = useMemo(() => drawSession(pool, task.show, ct.id, seed, course), [pool, task.show, ct.id, seed, course]);
  const [phase, setPhase] = useState<Phase>('intro');
  const [index, setIndex] = useState(0);
  const [ticks, setTicks] = useState<Ticks>({});
  const [notes, setNotes] = useState<Notes>({});
  const t = useT();

  const q = session[index];
  const left = useCountdown(phase === 'asking', q?.id ?? '', task.secondsPerQuestion);
  const score = sessionScore(session, ticks);
  const passed = score >= task.passScore;
  const passPercent = toPercent(task.passScore);
  const isLast = index === session.length - 1;
  const topics = topicSlugs(pool, course).map((slug) => topicLabel(slug, course));

  const buildPrompt = () => claudePrompt(pool, session.length, course);
  const buildSheet = () => mentorSheet(task.title, pool, session.length, course);

  const start = () => {
    setTicks({});
    setNotes({});
    setIndex(0);
    setPhase('asking');
    scrollToTop();
  };

  const advance = () => {
    if (isLast) {
      recordAttempt(ct.id, passed);
      setPhase('results');
    } else {
      setIndex(index + 1);
      setPhase('asking');
    }
    scrollToTop();
  };

  const toggle = (questionId: string, point: number) =>
    setTicks((prev) => {
      const said = prev[questionId] ?? [];
      return { ...prev, [questionId]: said.includes(point) ? said.filter((x) => x !== point) : [...said, point] };
    });

  const claudeButton = (
    <CopyButton
      label={t.techCheck.claude}
      className="btn btn-secondary"
      build={buildPrompt}
      title={t.techCheck.claudeTitle}
    />
  );

  if (phase === 'intro' || !q) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-7 lg:px-8">
        {header}
        {task.intro && <Markdown>{task.intro}</Markdown>}
        <div className="card mt-5 p-5">
          <div className="text-sm font-semibold">{t.techCheck.howItWorks}</div>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm">
            <li>
              <Rich text={t.techCheck.step1(Math.round(task.secondsPerQuestion / SECONDS_PER_MINUTE))} />
            </li>
            <li>{t.techCheck.step2}</li>
            <li>
              {t.techCheck.step3(passPercent)}
            </li>
          </ol>
          <p className="mt-3 text-sm text-muted">
            {t.techCheck.fromBank(session.length, pool.length)}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {topics.map((topic) => (
              <span key={topic} className="chip whitespace-normal">
                {topic}
              </span>
            ))}
          </div>
          {session.length === 0 ? (
            <div className="mt-4">
              <Callout tone="warn" title={t.techCheck.noQuestions}>
                {t.techCheck.noQuestionsText}
              </Callout>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={start}>
                {t.techCheck.start}
              </button>
              {claudeButton}
              <CopyButton
                label={t.techCheck.mentor}
                className="btn btn-secondary"
                build={buildSheet}
                title={t.techCheck.mentorTitle}
              />
            </div>
          )}
        </div>
        <div className="mt-6">
          <HintsPanel taskId={ct.id} hints={task.hints} />
        </div>
      </div>
    );
  }

  if (phase === 'results') {
    return (
      <div className="mx-auto max-w-3xl px-5 py-7 lg:px-8">
        {header}
        <div className="space-y-4">
          <Callout tone={passed ? 'ok' : 'bad'} title={passed ? t.techCheck.passed(toPercent(score)) : t.techCheck.notYet(toPercent(score))}>
            {passed
              ? t.techCheck.passedText
              : t.techCheck.failedText(passPercent)}
          </Callout>
          <NextActions passed={passed} onSimilar={onSimilar} similarLabel={t.quiz.newSet} next={next} />
          <TopicTable questions={session} ticks={ticks} course={course} passScore={task.passScore} />
          <QuestionReview questions={session} ticks={ticks} notes={notes} />
          <div className="flex flex-wrap items-center gap-2">
            {claudeButton}
            <CopyForReview build={() => reviewBundle(task.title, session, ticks, notes)} />
          </div>
          <HintsPanel taskId={ct.id} hints={task.hints} />
        </div>
      </div>
    );
  }

  const said = ticks[q.id] ?? [];
  const overtime = left < 0;

  return (
    <div className="mx-auto max-w-3xl px-5 py-7 lg:px-8">
      {header}
      <div className="mb-3">
        <ScoreBar share={index / session.length} />
      </div>
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-muted">
            {t.techCheck.questionOf(index + 1, session.length)}
          </span>
          {/* Module titles can be longer than a phone screen: these chips wrap. */}
          <span className="chip whitespace-normal">{topicLabel(q.module, course)}</span>
        </div>
        <div className="mt-3 text-[1.05rem]">
          <Markdown>{q.question}</Markdown>
        </div>

        {phase === 'asking' && (
          <>
            <div className={`mt-3 font-mono text-sm tabular-nums ${overtime ? 'text-warn' : 'text-muted'}`}>
              <TextIcon name="clock" />{formatClock(left)}
              {overtime && t.techCheck.timeUp}
            </div>
            <textarea
              className="input mt-3 min-h-24"
              placeholder={t.techCheck.notesPlaceholder}
              value={notes[q.id] ?? ''}
              onChange={(e) => setNotes((prev) => ({ ...prev, [q.id]: e.target.value }))}
            />
            <button className="btn btn-primary mt-3" onClick={() => setPhase('reveal')}>
              {t.techCheck.showModel}
            </button>
          </>
        )}

        {phase === 'reveal' && (
          <>
            {notes[q.id]?.trim() && (
              <div className="mt-3 rounded-lg bg-sunken px-3 py-2 text-sm">
                <div className="text-xs text-muted">{t.techCheck.yourNotes}</div>
                <p className="whitespace-pre-wrap">{notes[q.id]}</p>
              </div>
            )}
            <div className="mt-4 rounded-xl border border-ok/40 bg-ok-soft px-4 py-3">
              <div className="text-xs font-semibold text-ok">{t.techCheck.modelAnswer}</div>
              <Markdown compact>{q.answer}</Markdown>
            </div>
            <KeyPoints q={q} said={said} onToggle={(i) => toggle(q.id, i)} />
            {q.followUp && <FollowUp key={q.id} followUp={q.followUp} />}
            <button className="btn btn-primary mt-4" onClick={advance}>
              {isLast ? t.techCheck.results : t.techCheck.nextQuestion}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default TechCheckTaskView;
