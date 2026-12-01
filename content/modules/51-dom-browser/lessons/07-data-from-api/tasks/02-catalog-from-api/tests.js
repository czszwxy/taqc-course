const list = () => must($('#product-list'), 'Немає #product-list.');
const status = () => text(must($('#status'), 'Немає #status.'));
const names = () => $$('#product-list .name').map((el) => text(el));
const busy = () => list().getAttribute('aria-busy');
const lastCall = () => {
  const calls = fetchCalls();
  return calls[calls.length - 1];
};
const params = (call) => Object.fromEntries(new URL(call.url).searchParams);

describe('loading products', () => {
  it('on start: in-stock products from the API', () => {
    expect(fetchCalls().length, 'На старті має бути один запит').toBe(1);
    const call = fetchCalls()[0];
    expect([call.method, new URL(call.url).origin + new URL(call.url).pathname, params(call)]).toEqual(['GET', 'https://api.gadgetly.test/api/products', { inStock: 'true' }]);
    expect(names().length, 'Товарів у наявності — 10').toBe(10);
    expect([status(), busy()]).toEqual(['Знайдено: 10', 'false']);
  }, 'void load() на старті: GET {API}/products?inStock=true.');

  it('prices are shown as "2999 грн"', () => {
    const prices = $$('#product-list .price').map((el) => text(el));
    expect(prices.every((p) => /^\d+ грн$/.test(p)), `Ціни: ${prices.slice(0, 3).join(', ')}…`).toBe(true);
  }, 'price.textContent = `${product.price} грн`');

  it('shows "Завантаження…" while the request is on its way', async () => {
    pauseFetch();
    await select(must($('#category'), 'Немає #category.'), 'Headphones');
    expect([status(), busy(), isHidden($('#retry'))]).toEqual(['Завантаження…', 'true', true]);
    await resumeFetch();
    expect(names()).toEqual(['Wireless Headphones H1', 'Noise Cancelling Headphones']);
    expect([status(), busy()]).toEqual(['Знайдено: 2', 'false']);
    expect(params(lastCall())).toEqual({ inStock: 'true', category: 'Headphones' });
  }, 'Спершу стан завантаження, потім await fetch; категорія — params.set("category", category.value).');

  it('an empty result says so', async () => {
    await select($('#category'), 'Tablets');
    expect([names().length, status()]).toEqual([0, 'Нічого не знайдено']);
  }, "0 товарів — 'Нічого не знайдено', а не порожнє місце.");
});

describe('errors', () => {
  it('no network: a message and a retry button', async () => {
    breakFetch('offline');
    await select($('#category'), 'Phones');
    expect([status(), names().length, isHidden($('#retry')), busy()]).toEqual(['Не вдалося завантажити товари', 0, false, 'false']);
  }, 'catch: очисти список, покажи повідомлення і #retry; finally: aria-busy="false".');

  it('«Спробувати ще раз» loads again', async () => {
    fixFetch();
    await click($('#retry'));
    expect(names()).toEqual(['Phone S10', 'Phone Mini']);
    expect([status(), isHidden($('#retry'))]).toEqual(['Знайдено: 2', true]);
  }, "retry.addEventListener('click', load) — і схована кнопка після успіху.");

  it('a 500 answer is an error too', async () => {
    breakFetch('server-error');
    await click($('#retry'));
    expect([status(), names().length, isHidden($('#retry'))]).toEqual(['Не вдалося завантажити товари', 0, false]);
    fixFetch();
  }, 'fetch не кидає помилку на 500: if (!response.ok) throw new Error(...).');

  it('the script throws no errors', () => {
    expect(pageErrors()).toEqual([]);
  });
});
