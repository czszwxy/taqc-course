const button = (id) => must($(`li[data-id="${id}"] button.compare`), `Немає button.compare у li[data-id="${id}"].`);
const pressed = () => $$('li').filter((li) => li.querySelector('button.compare')?.getAttribute('aria-pressed') === 'true').map((li) => li.dataset.id);
const disabled = () => $$('li').filter((li) => li.querySelector('button.compare')?.disabled).map((li) => li.dataset.id);
const saved = () => {
  try {
    return JSON.parse(localStorage.getItem('gadgetly:compare') ?? 'null');
  } catch {
    return 'зламаний JSON';
  }
};
const savedNote = () => Boolean($('.saved')) && text($('.saved')) === 'Збережено ✓';

describe('compare list', () => {
  if (visit === 'first') {
    it('a fresh visit: nothing chosen, default title, no «Збережено»', () => {
      expect([pressed(), document.title, savedNote(), Boolean($('.limit'))]).toEqual([[], 'Каталог — Gadgetly', false, false]);
    }, 'Порожній список: заголовок «Каталог — Gadgetly», напис «Збережено ✓» лише після кліку.');

    it('a click adds, saves and changes the title', async () => {
      await click(button(3));
      expect([pressed(), saved(), document.title, text(button(3))]).toEqual([['3'], [3], 'Порівняння (1) — Gadgetly', 'У порівнянні']);
    }, 'Ефекти з [ids]: localStorage.setItem(KEY, JSON.stringify(ids)) і document.title = `Порівняння (${ids.length}) — Gadgetly`.');

    it('«Збережено ✓» shows for 2 seconds', async () => {
      expect(savedNote(), 'Одразу після кліку').toBe(true);
      await tick(1999);
      expect(savedNote(), 'Через 1999 мс ще видно').toBe(true);
      await tick(1);
      expect(savedNote(), 'Через 2000 мс сховано').toBe(false);
    }, 'setTimeout(() => setShowSaved(false), 2000) в ефекті.');

    it('a new click restarts the 2 seconds', async () => {
      await click(button(7));
      await tick(1500);
      await click(button(8));
      await tick(1000);
      expect(savedNote(), 'Через 1 с після другого кліку напис ще видно').toBe(true);
      await tick(1000);
      expect(savedNote()).toBe(false);
    }, 'Очищення ефекту: return () => clearTimeout(timer) — інакше перший таймер сховає напис раніше.');

    it('three is the limit', () => {
      expect([pressed(), disabled(), text(must($('.limit'), 'Немає .limit, коли обрано 3 товари.'))]).toEqual([['3', '7', '8'], ['12', '14'], 'Можна порівняти до 3 товарів']);
    }, 'const full = ids.length >= 3; disabled={full && !chosen}; {full && <p className="limit">…</p>}');

    it('removing one unlocks the others', async () => {
      await click(button(7));
      expect([pressed(), disabled(), Boolean($('.limit')), saved(), document.title]).toEqual([['3', '8'], [], false, [3, 8], 'Порівняння (2) — Gadgetly']);
    }, 'Повторний клік прибирає id: current.filter((x) => x !== id).');
  }

  if (visit === 'returning') {
    it('the saved list is restored on load', () => {
      expect([pressed(), document.title, savedNote()]).toEqual([['3', '7'], 'Порівняння (2) — Gadgetly', false]);
    }, 'useState(loadIds) — функцію, а не loadIds(): React прочитає сховище один раз. «Збережено ✓» при відкритті не показуй.');

    it('adding continues the saved list', async () => {
      await click(button(12));
      expect([pressed(), saved()]).toEqual([['3', '7', '12'], [3, 7, 12]]);
    }, 'Стан почався зі збереженого — далі звичайне додавання.');

    it('an empty list brings the default title back', async () => {
      await click(button(3));
      await click(button(7));
      await click(button(12));
      expect([pressed(), saved(), document.title]).toEqual([[], [], 'Каталог — Gadgetly']);
    }, 'Ефект заголовка для порожнього списку теж: ids.length > 0 ? `Порівняння (…)` : \'Каталог — Gadgetly\'.');
  }

  if (visit === 'foreign') {
    it('saved data of another shape gives an empty list', () => {
      expect([pageErrors(), pressed(), document.title]).toEqual([[], [], 'Каталог — Gadgetly']);
    }, 'Перевір, що це масив чисел: parsed.every((id) => typeof id === \'number\'). Рядки "3" і "7" — не id.');
  }

  if (visit === 'broken') {
    it('broken saved data gives an empty list, not a crash', async () => {
      expect([pageErrors(), pressed(), document.title]).toEqual([[], [], 'Каталог — Gadgetly']);
      await click(button(14));
      expect(saved()).toEqual([14]);
    }, 'try / catch навколо JSON.parse і перевірка, що це масив чисел.');
  }

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console.');
});
