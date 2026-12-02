const add = (id) => must($(`button[data-add="${id}"]`), `Немає кнопки data-add="${id}".`);
const line = (id) => must($(`ul.cart li[data-id="${id}"]`), `Немає рядка кошика li[data-id="${id}"].`);
const lines = () => $$('ul.cart li').map((li) => [li.dataset.id, text(li.querySelector('output')), text(li.querySelector('.line-total'))]);
const summary = () => text(must($('.summary'), 'Немає .summary.'));
const clearButton = () => must($('button.clear'), 'Немає button.clear.');
const inLine = (id, selector) => must(line(id).querySelector(selector), `У рядку ${id} немає ${selector}.`);

describe('cart', () => {
  it('starts empty', () => {
    expect([text($('.empty')), lines(), summary(), clearButton().disabled]).toEqual(['Кошик порожній', [], 'Товарів: 0 · Сума: 0 грн', true]);
  }, 'useState<CartLine[]>([]), {cart.length === 0 ? <p className="empty">…</p> : <ul className="cart">…</ul>}.');

  it('«Додати» adds lines', async () => {
    await click(add(7));
    await click(add(11));
    expect(lines()).toEqual([['7', '1', '2499 грн'], ['11', '1', '249 грн']]);
    expect([summary(), clearButton().disabled, Boolean($('.empty'))]).toEqual(['Товарів: 2 · Сума: 2748 грн', false, false]);
  }, 'setCart([...lines, { ...item, qty: 1 }]) — новий масив. Після push + setCart(cart) екран не оновиться.');

  it('adding the same product again increases its quantity', async () => {
    await click(add(7));
    expect(lines()).toEqual([['7', '2', '4998 грн'], ['11', '1', '249 грн']]);
    expect(summary()).toBe('Товарів: 3 · Сума: 5247 грн');
  }, 'Якщо товар уже є: lines.map((l) => (l.id === id ? { ...l, qty: l.qty + 1 } : l)).');

  it('«Більше» and «Менше» change one line', async () => {
    await click(inLine(11, 'button[aria-label="Більше"]'));
    expect(lines()).toEqual([['7', '2', '4998 грн'], ['11', '2', '498 грн']]);
    await click(inLine(7, 'button[aria-label="Менше"]'));
    expect(lines()).toEqual([['7', '1', '2499 грн'], ['11', '2', '498 грн']]);
    expect(inLine(7, 'button[aria-label="Менше"]').disabled, 'На кількості 1 «Менше» вимкнена').toBe(true);
  }, 'Новий об\'єкт рядка: { ...line, qty: line.qty + delta }, а не line.qty++.');

  it('«Видалити» removes only its line', async () => {
    await click(inLine(7, 'button.remove'));
    expect(lines()).toEqual([['11', '2', '498 грн']]);
    expect(summary()).toBe('Товарів: 2 · Сума: 498 грн');
  }, 'setCart(lines.filter((l) => l.id !== id))');

  it('«Очистити кошик» empties it', async () => {
    await click(add(9));
    await click(clearButton());
    expect([text($('.empty')), lines(), summary(), clearButton().disabled]).toEqual(['Кошик порожній', [], 'Товарів: 0 · Сума: 0 грн', true]);
  }, 'setCart([])');

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console: key у кожному map!');
});
