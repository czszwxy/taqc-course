import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Text sizes of lesson theory (multipliers of the base size); the learner steps through them with A− / A+. */
const SMALL = 0.9;
const NORMAL = 1;
const LARGE = 1.12;
const LARGER = 1.25;
const LARGEST = 1.4;
export const READING_SCALES = [SMALL, NORMAL, LARGE, LARGER, LARGEST] as const;
const DEFAULT_STEP = 1;

/** Per device on purpose (a phone and a monitor want different sizes), so it is not part of the synced settings. */
export const useReadingSize = create<{ step: number; setStep: (step: number) => void }>()(
  persist(
    (set) => ({
      step: DEFAULT_STEP,
      setStep: (step) => set({ step: Math.min(READING_SCALES.length - 1, Math.max(0, step)) }),
    }),
    { name: 'my-university:reading', version: 1 },
  ),
);
