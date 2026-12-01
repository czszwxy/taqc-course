type Theme = 'light' | 'dark';

const KEY = 'gadgetly:theme';
const toggle = document.querySelector<HTMLButtonElement>('#theme-toggle');
if (!toggle) throw new Error('Немає #theme-toggle');

const isTheme = (value: string | null): value is Theme => value === 'light' || value === 'dark';

const saved = localStorage.getItem(KEY);
let theme: Theme = isTheme(saved) ? saved : 'light';

const apply = (): void => {
  document.documentElement.dataset.theme = theme;
  toggle.setAttribute('aria-pressed', String(theme === 'dark'));
};

toggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem(KEY, theme);
  apply();
});

apply();
