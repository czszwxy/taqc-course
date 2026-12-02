import { flushSync } from 'react-dom';
import { useSettings, type Theme } from '../features/progress/store';

const REVEAL_MS = 460;
const REVEAL_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
const HALF = 0.5;

/** The new theme grows as a circle from the pressed toggle until it covers the farthest corner of the window. */
async function revealFrom(transition: ViewTransition, x: number, y: number): Promise<void> {
  const root = document.documentElement;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  try {
    await transition.ready;
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: REVEAL_MS, easing: REVEAL_EASE, pseudoElement: '::view-transition-new(root)' },
    );
    await transition.finished;
  } catch {
    /* the transition was skipped (another one started, or the tab was hidden): the theme is already applied */
  } finally {
    root.classList.remove('theme-reveal');
  }
}

/**
 * Switches paper ↔ blueprint through the View Transitions API, so the colours never jump all at once.
 * With `from` (the toggle that was pressed) the new theme spreads from that button as a growing circle; without it,
 * or with reduced motion, it is the browser's plain cross-fade. Browsers without the API switch instantly.
 * The class and the store change inside the transition, so its "after" picture already has the new theme and icon.
 * The animation waits for a painted frame, so it stalls in a hidden preview pane.
 */
export function switchTheme(next: Theme, from?: Element | null): void {
  const root = document.documentElement;
  const apply = (): void => {
    root.classList.toggle('dark', next === 'dark');
    flushSync(() => useSettings.getState().setTheme(next));
  };
  if (typeof document.startViewTransition !== 'function') {
    apply();
    return;
  }
  const reveal = from && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reveal) {
    document.startViewTransition(apply);
    return;
  }
  const box = from.getBoundingClientRect();
  root.classList.add('theme-reveal');
  void revealFrom(document.startViewTransition(apply), box.left + box.width * HALF, box.top + box.height * HALF);
}
