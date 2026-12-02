const form = () => must($('form'), 'Немає <form>.');
const field = (id) => must($(`#${id}`), `Немає #${id}.`);
const rows = () => $$('ul.items li').map((li) => [text(li.querySelector('label')), li.classList.contains('done'), Boolean(li.querySelector('input[type="checkbox"]')?.checked)]);
const rowOf = (name) => must($$('ul.items li').find((li) => text(li.querySelector('label')).startsWith(`${name} ×`)), `Немає пункту «${name}».`);
const filterButton = (label) => must($$('[role="group"] button').find((b) => text(b) === label), `Немає кнопки фільтра «${label}».`);
const pressedFilter = () => $$('[role="group"] button').filter((b) => b.getAttribute('aria-pressed') === 'true').map(text);
const left = () => text(must($('.left'), 'Немає .left.'));
const empty = () => ($('.empty') ? text($('.empty')) : null);
// [aria-invalid="true"?, the text of the element aria-describedby points to]. aria-invalid="false" counts as valid.
const errorOf = (id) => {
  const el = field(id);
  const describedBy = el.getAttribute('aria-describedby');
  return [el.getAttribute('aria-invalid') === 'true' ? 'true' : null, describedBy && document.getElementById(describedBy) ? text(document.getElementById(describedBy)) : null];
};
const saved = () => {
  try {
    return JSON.parse(localStorage.getItem('gadgetly:shopping') ?? 'null');
  } catch {
    return 'зламаний JSON';
  }
};
const addItem = async (name, qty = '1') => {
  await fill(field('item'), name);
  await fill(field('qty'), qty);
  await submit(form());
};

describe('shopping list', () => {
  if (visit === 'first') {
    it('starts empty', () => {
      expect([rows(), empty(), left(), field('qty').value, pressedFilter()]).toEqual([[], 'Список порожній', 'Лишилося купити: 0', '1', ['Усі']]);
    }, 'Порожній список: <p className="empty">Список порожній</p>, фільтр «Усі» з aria-pressed="true".');

    it('adds an item and clears the form', async () => {
      await addItem('Павербанк', '2');
      expect([rows(), left(), field('item').value, field('qty').value, empty()]).toEqual([[['Павербанк × 2', false, false]], 'Лишилося купити: 1', '', '1', null]);
      expect(saved()).toEqual([{ id: 1, name: 'Павербанк', qty: 2, done: false }]);
    }, 'setItems([...items, { id, name: clean, qty: count, done: false }]) і ефект, що зберігає items.');

    it('checks the form: empty, duplicate, quantity', async () => {
      await addItem('   ');
      expect(errorOf('item')).toEqual(['true', 'Вкажи, що купити']);
      await addItem(' павербанк ');
      expect(errorOf('item')).toEqual(['true', 'Це вже є у списку']);
      await addItem('Чохол S10', '0');
      expect([errorOf('item'), errorOf('qty')]).toEqual([[null, null], ['true', 'Кількість — від 1']]);
      await addItem('Чохол S10', '1.5');
      expect(errorOf('qty')).toEqual(['true', 'Кількість — від 1']);
      expect(rows().length, 'З помилками нічого не додається').toBe(1);
    }, 'name.trim(), порівняння через toLowerCase(), Number.isInteger(n) && n >= 1; aria-invalid і aria-describedby на полі з помилкою.');

    it('marks an item as bought', async () => {
      await addItem('Чохол S10', '1');
      await check(must(rowOf('Павербанк').querySelector('input[type="checkbox"]'), 'Немає прапорця.'));
      expect([rows(), left()]).toEqual([[['Павербанк × 2', true, true], ['Чохол S10 × 1', false, false]], 'Лишилося купити: 1']);
      expect(saved().map((item) => [item.name, item.done])).toEqual([['Павербанк', true], ['Чохол S10', false]]);
    }, 'checked={item.done} і onChange={() => toggle(item.id)} — новий об\'єкт { ...item, done: !item.done }.');

    it('the filter shows to-buy and bought items', async () => {
      await click(filterButton('Треба купити'));
      expect([rows().map((r) => r[0]), pressedFilter()]).toEqual([['Чохол S10 × 1'], ['Треба купити']]);
      await click(filterButton('Куплено'));
      expect([rows().map((r) => r[0]), pressedFilter()]).toEqual([['Павербанк × 2'], ['Куплено']]);
      await click(filterButton('Усі'));
      expect(rows().length).toBe(2);
    }, 'items.filter((i) => filter === \'all\' || (filter === \'done\') === i.done) і aria-pressed={filter === option.id}.');

    it('removes an item; an empty filter says so', async () => {
      await click(must(rowOf('Павербанк').querySelector('button.remove'), 'Немає button.remove.'));
      await click(filterButton('Куплено'));
      expect([rows(), empty()]).toEqual([[], 'Тут поки нічого немає']);
      expect(saved().map((item) => item.name)).toEqual(['Чохол S10']);
    }, 'items.filter((i) => i.id !== id); якщо фільтр нічого не дав — <p className="empty">Тут поки нічого немає</p>.');
  }

  if (visit === 'returning') {
    it('the saved list is restored', () => {
      expect([rows(), left()]).toEqual([[['Павербанк × 2', true, true], ['Чохол S10 × 1', false, false]], 'Лишилося купити: 1']);
    }, 'useState(loadItems) з перевіркою, що це масив пунктів.');

    it('a new item gets the next id', async () => {
      await addItem('Кабель USB-C', '3');
      expect(saved().map((item) => [item.id, item.name])).toEqual([[1, 'Павербанк'], [4, 'Чохол S10'], [5, 'Кабель USB-C']]);
    }, 'Новий id = найбільший наявний + 1, щоб не повторився.');
  }

  if (visit === 'broken') {
    it('broken saved data gives an empty list, not a crash', async () => {
      expect([pageErrors(), rows(), empty()]).toEqual([[], [], 'Список порожній']);
      await addItem('Навушники');
      expect(saved()).toEqual([{ id: 1, name: 'Навушники', qty: 1, done: false }]);
    }, 'try / catch навколо JSON.parse і перевірка кожного пункту: id і qty — числа, name — рядок, done — булеве.');
  }

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console: key, value без onChange, checked без onChange.');
});
