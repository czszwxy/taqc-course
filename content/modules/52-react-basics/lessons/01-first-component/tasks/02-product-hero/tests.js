describe('product hero', () => {
  it('shows the product name in <h1>', () => {
    expect(text(must($('h1'), 'Немає <h1>.'))).toBe('Навушники Gadgetly Pods 2');
  }, '<h1>{product.name}</h1>');

  it('price, old price and the discount', () => {
    const price = must($('.price'), 'Немає .price.');
    expect(text(must(price.querySelector('s'), 'У .price немає <s> зі старою ціною.'))).toBe('2999 грн');
    expect(text(must(price.querySelector('.discount'), 'У .price немає .discount.'))).toBe('-17%');
    expect(text(price).startsWith('2499 грн'), 'Ціна на початку .price: «2499 грн»').toBe(true);
  }, 'Знижка: Math.round((1 - price / oldPrice) * 100) = 17.');

  it('the stars bar is as wide as the rating', () => {
    expect(must($('.stars'), 'Немає .stars.').style.width).toBe('94%');
  }, '4.7 / 5 × 100 = 94 → style={{ width: `${…}%` }} — об\'єкт, не рядок.');

  it('rating text', () => {
    expect(text(document.body).includes('4.7 ★ · 128 відгуків'), 'Текст «4.7 ★ · 128 відгуків» з product.rating і product.reviews').toBe(true);
  }, '{product.rating} ★ · {product.reviews} відгуків');

  it('the quantity field has a working label', () => {
    const input = must($('#qty'), 'Немає input#qty.');
    expect([input.type, input.min, input.value, accessibleName(input)]).toEqual(['number', '1', '1', 'Кількість']);
  }, '<label htmlFor="qty">Кількість</label> і <input id="qty" type="number" min={1} defaultValue={1} />');

  it('a «Купити» button', () => {
    const buy = must($('button.buy'), 'Немає button.buy.');
    expect([buy.type, text(buy)]).toEqual(['button', 'Купити']);
  }, '<button type="button" className="buy">Купити</button>');

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console: там і помилки, і попередження React.');
});
