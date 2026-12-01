const search = () => must($('#search'), 'Немає #search.');
const shown = () => $$('#results li').filter((li) => !isHidden(li)).map((li) => li.dataset.name);
const status = () => text(must($('#search-status'), 'Немає #search-status.'));

describe('debounced search', () => {
  it('nothing happens before the pause', async () => {
    await type(search(), 'mouse');
    expect(shown().length, 'Одразу після літер список ще не змінився').toBe(9);
    await tick(299);
    expect(shown().length, 'О 299 мс — ще ні').toBe(9);
  }, 'Фільтр — лише в setTimeout(…, 300), а не прямо в обробнику input.');

  it('300 ms after the last letter the list is filtered', async () => {
    await tick(1);
    expect(shown()).toEqual(['Wireless Mouse M2', 'Gaming Mouse X7']);
    expect(status()).toBe('Знайдено: 2');
  }, 'О 300 мс: сховай товари, у чиєму data-name немає запиту, і онови #search-status.');

  it('every new letter restarts the wait', async () => {
    await fill(search(), 'Pho');
    await tick(200);
    await type(search(), 'ne');
    await tick(200);
    expect(shown(), 'Через 200 мс після останньої літери фільтр ще не мав спрацювати').toEqual(['Wireless Mouse M2', 'Gaming Mouse X7']);
    await tick(100);
    expect(shown()).toEqual(['Phone S10', 'Phone Mini', 'Wireless Headphones H1', 'Noise Cancelling Headphones', 'Phone Case S10']);
    expect(status()).toBe('Знайдено: 5');
  }, 'clearTimeout(timer) перед кожним новим setTimeout — інакше спрацює старий таймер.');

  it('case and spaces do not matter', async () => {
    await fill(search(), '  HEADPHONES ');
    await tick(300);
    expect(shown()).toEqual(['Wireless Headphones H1', 'Noise Cancelling Headphones']);
  }, 'search.value.trim().toLowerCase() і name.toLowerCase().');

  it('no matches: a message', async () => {
    await fill(search(), 'tablet');
    await tick(300);
    expect([shown().length, status()]).toEqual([0, 'Нічого не знайдено']);
  }, "0 товарів — 'Нічого не знайдено'.");

  it('an empty query shows everything again', async () => {
    await fill(search(), '');
    await tick(300);
    expect([shown().length, status()]).toEqual([9, 'Знайдено: 9']);
  }, "''.includes('') — true, тож порожній запит показує все.");
});
