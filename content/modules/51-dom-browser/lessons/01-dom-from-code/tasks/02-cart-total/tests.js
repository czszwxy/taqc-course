describe('cart summary', () => {
  it('counts every item, not every line', () => {
    expect(text(must($('#items-count'), 'Немає #items-count.'))).toBe('4');
  }, 'Сума data-qty: 1 + 2 + 1 = 4. Не забудь Number(...) — dataset дає рядки.');

  it('totals price × quantity', () => {
    expect(text(must($('#cart-total'), 'Немає #cart-total.'))).toBe('3000 грн');
  }, '1800 × 1 + 150 × 2 + 900 × 1 = 3000. Формат: `${total} грн`.');

  it('shows free delivery from 3000 грн, the boundary included', () => {
    expect(isHidden(must($('#free-delivery'), 'Немає #free-delivery.')), 'Сума рівно 3000 грн, а «від 3000» включає саму межу — повідомлення має бути видно.').toBe(false);
  }, 'freeDelivery.hidden = total < 3000; — саме <, не <=: при 3000 блок видно.');

  it('the script throws no errors', () => {
    expect(pageErrors()).toEqual([]);
  }, 'Подивися вкладку Console: там видно, на якому рядку впав скрипт.');
});
