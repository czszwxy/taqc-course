/** Alt+M: no browser, Windows (Alt+Shift switches the keyboard layout) or Monaco shortcut uses it (Alt+L is Monaco's "find in selection"). */
export const LANGUAGE_SHORTCUT = 'Alt+M';

type KeyPress = Pick<KeyboardEvent, 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'isComposing'>;

/**
 * Alt+M by the physical key (`code`), so it also works in the Ukrainian layout, where the key types "ь".
 * Ctrl+Alt is AltGr on Windows (it types letters such as Polish "ł"), so any other modifier means "not ours".
 */
export function isLanguageShortcut(e: KeyPress): boolean {
  return e.code === 'KeyM' && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.repeat && !e.isComposing;
}
