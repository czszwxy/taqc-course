const NAMES = ['Кабель USB-C <1 м>', 'Бездротова мишка M2', 'Ігрова мишка X7', 'Механічна клавіатура K8', 'Чохол & скло для Phone S10'];

describe('product cards', () => {
  it('one card per product, in order, inside #product-list', () => {
    const cards = $$('#product-list > li.product-card');
    expect(cards.length, 'Карток у #product-list').toBe(5);
    expect(cards.map((card) => text(card.querySelector('.product-name')))).toEqual(NAMES);
  }, 'Для кожного товару — копія template.content.firstElementChild (cloneNode(true)), list.append(card).');

  it('names with < and & are shown as text', () => {
    expect(text($('.product-name')), 'Назва з кутовими дужками має бути видно повністю — як текст.').toBe('Кабель USB-C <1 м>');
    expect($$('#product-list b, #product-list script').length).toBe(0);
  }, 'name.textContent = product.name — не innerHTML.');

  it('prices and data-id', () => {
    const cards = $$('#product-list > li');
    expect(cards.map((card) => text(card.querySelector('.product-price')))).toEqual(['249 грн', '499 грн', '1299 грн', '2199 грн', '399 грн']);
    expect(cards.map((card) => card.dataset.id)).toEqual(['p04', 'p01', 'p02', 'p03', 'p14']);
  }, 'price.textContent = `${product.price} грн`; card.dataset.id = product.id;');

  it('only the sold-out product is marked and shows its badge', () => {
    const cards = $$('#product-list > li');
    expect(cards.map((card) => card.classList.contains('product-card--out'))).toEqual([false, false, true, false, false]);
    expect(cards.map((card) => !isHidden(card.querySelector('.badge')))).toEqual([false, false, true, false, false]);
  }, "card.classList.toggle('product-card--out', !product.inStock); badge.hidden = product.inStock;");

  it('#found shows the number of products', () => {
    expect(text(must($('#found'), 'Немає #found.'))).toBe('Знайдено: 5');
  }, 'found.textContent = `Знайдено: ${products.length}`;');
});
