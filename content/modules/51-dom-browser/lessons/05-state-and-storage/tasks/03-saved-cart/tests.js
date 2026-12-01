const add = (id) => must($(`.add[data-id="${id}"]`), `Немає кнопки «Додати» для ${id}.`);
const summary = () => [text(must($('#cart-count'), 'Немає #cart-count.')), text(must($('#cart-total'), 'Немає #cart-total.'))];
const savedCart = () => {
  const raw = localStorage.getItem('gadgetly:cart');
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return `не JSON: ${raw}`;
  }
};

describe('cart', () => {
  if (visit === 'first') {
    it('starts empty', () => {
      expect(summary()).toEqual(['0', '0 грн']);
    }, 'render() на старті.');

    it('«Додати» adds and counts pieces and money', async () => {
      await click(add('p04'));
      await click(add('p11'));
      await click(add('p04'));
      expect(summary()).toEqual(['3', '3497 грн']);
    }, 'Новий товар — { id, qty: 1 }, наявний — qty + 1. Сума: 2 × 249 + 2999.');

    it('the cart is saved as JSON lines', () => {
      expect(savedCart(), 'localStorage "gadgetly:cart"').toEqual([{ id: 'p04', qty: 2 }, { id: 'p11', qty: 1 }]);
    }, "save(): localStorage.setItem('gadgetly:cart', JSON.stringify(cart)) після кожної зміни.");

    it('«Очистити кошик» empties it and the saved copy', async () => {
      await click(must($('#clear-cart'), 'Немає #clear-cart.'));
      expect(summary()).toEqual(['0', '0 грн']);
      const saved = savedCart();
      expect(saved === null || (Array.isArray(saved) && saved.length === 0), `У сховищі після очищення: ${JSON.stringify(saved)}`).toBe(true);
    }, 'Очищення — теж зміна стану: збережи порожній кошик (або removeItem).');
  }

  if (visit === 'returning') {
    it('a saved cart is restored on load', () => {
      expect(summary(), 'Збережено 2 × p04 і 1 × p11').toEqual(['3', '3497 грн']);
    }, 'На старті: cart = load() і render().');

    it('adding continues the saved cart', async () => {
      await click(add('p04'));
      expect(summary()).toEqual(['4', '3746 грн']);
      expect(savedCart()).toEqual([{ id: 'p04', qty: 3 }, { id: 'p11', qty: 1 }]);
    }, 'Наявний рядок отримує qty + 1, порядок рядків не змінюється.');
  }

  if (visit === 'broken' || visit === 'foreign') {
    it('bad saved data gives an empty cart, not a crash', () => {
      expect(pageErrors(), 'Скрипт не має падати через дані у сховищі').toEqual([]);
      expect(summary()).toEqual(['0', '0 грн']);
    }, 'try / catch навколо JSON.parse і перевірка форми (Array.isArray + id: string, qty: number).');

    it('the cart still works', async () => {
      await click(add('p01'));
      expect(summary()).toEqual(['1', '499 грн']);
      expect(savedCart()).toEqual([{ id: 'p01', qty: 1 }]);
    }, 'Після невдалого завантаження — звичайний порожній кошик.');
  }
});
