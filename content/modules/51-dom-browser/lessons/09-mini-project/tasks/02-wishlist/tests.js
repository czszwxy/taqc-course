const wish = (id) => must($(`#product-list li[data-id="${id}"] .wish`), `Немає сердечка для ${id} (або в <li> немає data-id).`);
const pressed = () => $$('#product-list li').filter((li) => li.querySelector('.wish')?.getAttribute('aria-pressed') === 'true').map((li) => li.dataset.id);
const shown = () => $$('#product-list li').map((li) => li.dataset.id);
const count = () => text(must($('#wishlist-count'), 'Немає #wishlist-count.'));
const status = () => text(must($('#status'), 'Немає #status.'));
const saved = () => {
  try {
    return JSON.parse(localStorage.getItem('gadgetly:wishlist') ?? 'null');
  } catch {
    return 'зламаний JSON';
  }
};
const onlyWishlist = () => must($('#only-wishlist'), 'Немає #only-wishlist.');

describe('wishlist', () => {
  if (visit === 'first') {
    it('the catalog loads with names, prices and hearts', () => {
      expect(shown().length, 'Товарів у наявності — 10').toBe(10);
      expect([status(), count()]).toEqual(['Показано: 10', '0']);
      const first = must($('#product-list li'), 'Немає жодного товару.');
      expect([text(first.querySelector('.name')), text(first.querySelector('.price')), first.querySelector('.wish')?.getAttribute('aria-label'), first.querySelector('.wish')?.getAttribute('aria-pressed')]).toEqual([
        'Wireless Mouse M2',
        '499 грн',
        'В обране: Wireless Mouse M2',
        'false',
      ]);
    }, 'renderItem: data-id, .name, .price, aria-label «В обране: …» і aria-pressed.');

    it('a heart adds to the wishlist and saves it', async () => {
      await click(wish(11));
      await click(wish(5));
      expect(pressed()).toEqual(['5', '11']);
      expect([count(), saved()]).toEqual(['2', [11, 5]]);
    }, 'Клік: додай id, save(), render(). Порядок у сховищі — порядок додавання.');

    it('the same heart removes it again', async () => {
      await click(wish(11));
      expect(pressed()).toEqual(['5']);
      expect([count(), saved()]).toEqual(['1', [5]]);
    }, 'Якщо id вже є — прибери його (filter).');

    it('«Лише обране» shows only wished products', async () => {
      await check(onlyWishlist());
      expect([shown(), status()]).toEqual([['5'], 'Показано: 1']);
    }, "onlyWishlist.addEventListener('change', render) і фільтр у render().");

    it('removing the last one under the filter says the wishlist is empty', async () => {
      await click(wish(5));
      expect([shown(), status(), count()]).toEqual([[], 'У обраному порожньо', '0']);
      await uncheck(onlyWishlist());
      expect(shown().length).toBe(10);
    }, "Під фільтром без обраних — 'У обраному порожньо'.");
  }

  if (visit === 'returning') {
    it('the saved wishlist is restored', () => {
      expect([count(), pressed()]).toEqual(['2', ['5', '11']]);
    }, 'wishlist = loadWishlist() на старті, а render() показує aria-pressed за ним.');

    it('the filter shows the saved products', async () => {
      await check(onlyWishlist());
      expect([shown(), status()]).toEqual([['5', '11'], 'Показано: 2']);
    }, 'Фільтр працює і для збереженого обраного.');
  }

  if (visit === 'broken') {
    it('broken saved data gives an empty wishlist, not a crash', async () => {
      expect(pageErrors()).toEqual([]);
      expect([count(), shown().length, pressed()]).toEqual(['0', 10, []]);
      await click(wish(8));
      expect(saved()).toEqual([8]);
    }, 'try / catch навколо JSON.parse і перевірка, що це масив чисел.');
  }
});
