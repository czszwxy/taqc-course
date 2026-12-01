/**
 * A fake clock for the hidden page of Check: the learner's setTimeout / setInterval / requestAnimationFrame only run
 * when a check moves the clock with `await tick(ms)`. Checks of debounced search, auto-hiding messages or timers
 * are then exact and instant — and never wait for real time, which browsers slow down in background tabs.
 * The runtime puts these functions on `window` in Check; its own code keeps the real timers (real-timers.ts).
 */
export interface PageTimers {
  setTimeout: (handler: unknown, delay?: number, ...args: unknown[]) => number;
  clearTimeout: (id?: number) => void;
  setInterval: (handler: unknown, delay?: number, ...args: unknown[]) => number;
  clearInterval: (id?: number) => void;
  requestAnimationFrame: (callback: (time: number) => void) => number;
  cancelAnimationFrame: (id?: number) => void;
}

export interface FakeClock {
  timers: PageTimers;
  /** Moves the clock forward and runs every timer that becomes due (in time order), letting promises settle between them. */
  tick: (ms: number) => Promise<void>;
  /** Runs what is due right now (setTimeout 0, resolved promises) — after a click or an input event. */
  settle: () => Promise<void>;
  /** Milliseconds since the page opened, on the fake clock. */
  now: () => number;
}

interface Timer {
  at: number;
  run: () => void;
  /** Repeat period of setInterval; undefined for setTimeout. */
  every?: number;
}

/** One frame of requestAnimationFrame on the fake clock (60 frames per second). */
const FRAME_MS = 16;
/** setInterval(fn, 0) would never let the clock move: the shortest period is 1 ms. */
const MIN_INTERVAL_MS = 1;
/** Timers run by one tick / settle before the clock gives up (a timer that keeps scheduling itself at once). */
const MAX_RUNS = 10_000;

export function createFakeClock(onError: (error: unknown) => void, flush: () => Promise<void>): FakeClock {
  const timers = new Map<number, Timer>();
  let nextId = 1;
  let current = 0;

  const add = (handler: unknown, delay: number | undefined, args: unknown[], repeat: boolean): number => {
    const id = nextId++;
    const wait = Math.max(0, Number(delay) || 0);
    const run = (): void => {
      if (typeof handler === 'function') (handler as (...a: unknown[]) => void)(...args);
    };
    timers.set(id, { at: current + wait, run, every: repeat ? Math.max(MIN_INTERVAL_MS, wait) : undefined });
    return id;
  };
  const remove = (id?: number): void => {
    if (id !== undefined) timers.delete(id);
  };

  /** The timer that is due first (the earliest; equal times keep the order they were set in). */
  const nextDue = (limit: number): [number, Timer] | undefined =>
    [...timers.entries()].filter(([, t]) => t.at <= limit).reduce<[number, Timer] | undefined>((best, entry) => (best === undefined || entry[1].at < best[1].at ? entry : best), undefined);

  const fire = ([id, timer]: [number, Timer]): void => {
    current = Math.max(current, timer.at);
    if (timer.every === undefined) timers.delete(id);
    else timers.set(id, { ...timer, at: timer.at + timer.every });
    try {
      timer.run();
    } catch (error) {
      onError(error);
    }
  };

  const runUntil = async (limit: number, runs: number): Promise<void> => {
    const due = nextDue(limit);
    if (due === undefined) return;
    if (runs >= MAX_RUNS) {
      onError(new Error(`Timers kept firing: more than ${MAX_RUNS} ran without the time moving on — does a timer schedule itself again and again?`));
      return;
    }
    fire(due);
    await flush();
    await runUntil(limit, runs + 1);
  };

  return {
    timers: {
      setTimeout: (handler, delay, ...args) => add(handler, delay, args, false),
      clearTimeout: remove,
      setInterval: (handler, delay, ...args) => add(handler, delay, args, true),
      clearInterval: remove,
      requestAnimationFrame: (callback) => add(() => callback(current), FRAME_MS, [], false),
      cancelAnimationFrame: remove,
    },
    tick: async (ms) => {
      await flush();
      const target = current + Math.max(0, ms);
      await runUntil(target, 0);
      current = target;
      await flush();
    },
    settle: async () => {
      await flush();
      await runUntil(current, 0);
      await flush();
    },
    now: () => current,
  };
}
