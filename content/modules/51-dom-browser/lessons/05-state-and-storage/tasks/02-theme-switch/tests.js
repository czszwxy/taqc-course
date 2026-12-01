const html = document.documentElement;
const toggle = () => must($('#theme-toggle'), 'Немає #theme-toggle.');
const shown = () => [html.dataset.theme ?? '(немає)', toggle().getAttribute('aria-pressed')];

describe('theme', () => {
  if (visit === 'first') {
    it('a first visit starts light', () => {
      expect(shown(), 'data-theme і aria-pressed на старті').toEqual(['light', 'false']);
    }, "На старті одразу apply(): data-theme='light', aria-pressed='false'.");

    it('a click switches to dark and saves it', async () => {
      await click(toggle());
      expect(shown()).toEqual(['dark', 'true']);
      expect(localStorage.getItem('gadgetly:theme'), 'У сховищі під ключем gadgetly:theme').toBe('dark');
    }, "localStorage.setItem('gadgetly:theme', theme) — у кожному кліку.");

    it('the next click switches back and saves that too', async () => {
      await click(toggle());
      expect(shown()).toEqual(['light', 'false']);
      expect(localStorage.getItem('gadgetly:theme')).toBe('light');
    }, 'Перемикання в обидва боки.');
  }

  if (visit === 'saved-dark') {
    it('a saved dark theme is restored', () => {
      expect(shown(), 'Збережена темна тема має відкритися одразу').toEqual(['dark', 'true']);
    }, 'Прочитай localStorage.getItem(KEY) на старті й застосуй.');

    it('switching back to light is saved', async () => {
      await click(toggle());
      expect([...shown(), localStorage.getItem('gadgetly:theme')]).toEqual(['light', 'false', 'light']);
    }, 'Клік від збереженої темної теми — світла.');
  }

  if (visit === 'strange') {
    it('an unknown saved value falls back to light', () => {
      expect(shown(), 'Значення "purple" не тема — має бути світла').toEqual(['light', 'false']);
      expect(pageErrors()).toEqual([]);
    }, "Дозволь лише 'light' і 'dark': saved === 'dark' || saved === 'light' ? saved : 'light'.");
  }
});
