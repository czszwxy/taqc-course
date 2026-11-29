import { useEffect } from 'react';
import { useSettings, type Language } from '../features/progress/store';
import { en, type Dict } from './en';
import { uk } from './uk';
import { isLanguageShortcut } from './shortcut';

export type { Dict } from './en';

/**
 * Interface language. Components read texts with `useT()` (re-renders on a switch); code outside components
 * (error messages built when they happen) uses `tr()`. Lesson content is Ukrainian and is not translated.
 */
const DICTS: Record<Language, Dict> = { en, uk };

/** Each option is labelled in its own language, so a learner who cannot read the current one still finds theirs. */
export const LANGUAGES: { id: Language; code: string; name: string; title: string }[] = [
  { id: 'en', code: 'EN', name: 'English', title: 'English interface' },
  { id: 'uk', code: 'УК', name: 'Українська', title: 'Український інтерфейс' },
];

export { LANGUAGE_SHORTCUT } from './shortcut';

export function useT(): Dict {
  return DICTS[useSettings((s) => s.language)];
}

export function tr(): Dict {
  return DICTS[useSettings.getState().language];
}

export function toggleLanguage(): void {
  const { language, setLanguage } = useSettings.getState();
  setLanguage(language === 'en' ? 'uk' : 'en');
}

/** Listens on window in the capture phase: the key is taken before Monaco or a text field gets it, on every app page. */
export function useLanguageShortcut(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!isLanguageShortcut(e)) return;
      e.preventDefault();
      e.stopPropagation();
      toggleLanguage();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
