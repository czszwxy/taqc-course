describe('fixed script', () => {
  it('the script throws no errors', () => {
    expect(pageErrors()).toEqual([]);
  }, 'Подивися Console: «Cannot read properties of null» — елемент не знайшовся. Перевір, коли запускається скрипт і які селектори він шукає.');

  it('greets the customer by name', () => {
    expect(text(must($('#greeting'), 'Немає #greeting.'))).toBe('Вітаємо, Олена!');
  }, 'getElementById приймає id без «#»; ім\'я — document.body.dataset.customer.');

  it('shows how many lines are in the cart', () => {
    expect(text(must($('#cart-count'), 'Немає #cart-count.'))).toBe('3');
  }, 'Селектор id у querySelector — з решіткою: #cart-count. Рахуй лише рядки кошика .cart-line, а не всі <li> на сторінці.');

  it('the script waits for the HTML', () => {
    const script = must($('script[data-file="main.ts"]'), 'index.html не підключає main.ts.');
    expect(script.type === 'module' || document.head.contains(script) === false, 'Скрипт у <head> має бути type="module" (або defer), інакше він не бачить <body>.').toBe(true);
  }, '<script type="module" src="main.ts"></script>');
});
