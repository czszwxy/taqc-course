const section = (title) => must($$('section.catalog').find((s) => text(s.querySelector('h2')) === title), `Немає section.catalog з <h2>${title}</h2>.`);
const $$in = (selector, root) => Array.from(root.querySelectorAll(selector));

describe('product lists', () => {
  it('three sections with titles', () => {
    expect($$('section.catalog').map((s) => text(s.querySelector('h2')))).toEqual(['Від дешевших', 'Усі товари', 'Планшети']);
  }, '<section className="catalog"><h2>{title}</h2>…</section>');

  it('sortByPrice shows the cheapest first', () => {
    expect($$in('li .name', section('Від дешевших')).map(text)).toEqual(['USB-C Cable 1 m', 'Phone Case S10', 'Wireless Mouse M2', 'Gaming Mouse X7', 'Mechanical Keyboard K8', 'Gadgetly Pods 2']);
  }, '[...products].sort((a, b) => a.price - b.price)');

  it('the props array is not changed: «Усі товари» keeps the original order', () => {
    expect($$in('li .name', section('Усі товари')).map(text)).toEqual(['Wireless Mouse M2', 'Gadgetly Pods 2', 'Gaming Mouse X7', 'USB-C Cable 1 m', 'Mechanical Keyboard K8', 'Phone Case S10']);
  }, 'products.sort(...) сортує масив батька на місці — і другий список теж «пересортувався». Сортуй копію: [...products].sort(...).');

  it('data-id and prices', () => {
    expect($$in('li', section('Усі товари')).map((li) => [li.dataset.id, text(li.querySelector('.price'))])).toEqual([
      ['3', '499 грн'], ['7', '2499 грн'], ['2', '1299 грн'], ['11', '249 грн'], ['5', '2199 грн'], ['9', '399 грн'],
    ]);
  }, '<li key={p.id} data-id={p.id}>… <span className="price">{p.price} грн</span>');

  it('sold-out products are marked, the others are not', () => {
    expect($$in('li', section('Усі товари')).map((li) => [li.dataset.id, li.classList.contains('sold-out'), li.querySelector('.badge') ? text(li.querySelector('.badge')) : null])).toEqual([
      ['3', false, null], ['7', false, null], ['2', true, 'Немає в наявності'], ['11', false, null], ['5', false, null], ['9', true, 'Немає в наявності'],
    ]);
  }, 'className={p.inStock ? undefined : \'sold-out\'} і {!p.inStock && <span className="badge">…</span>}');

  it('counts', () => {
    expect($$('section.catalog .count').map(text)).toEqual(['Товарів: 6', 'Товарів: 6', 'Товарів: 0']);
  }, '<p className="count">Товарів: {shown.length}</p>');

  it('an empty list shows the empty state and no stray 0', () => {
    const empty = section('Планшети');
    expect([Boolean(empty.querySelector('ul, li')), text(empty.querySelector('.empty'))]).toEqual([false, 'У цій категорії поки нічого немає']);
    const strayText = Array.from(empty.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent.trim()).filter(Boolean);
    expect(strayText, 'Голий текст прямо в секції (наприклад, «0» від {shown.length && …})').toEqual([]);
  }, '{shown.length === 0 ? <p className="empty">…</p> : <ul>…</ul>} — а не {shown.length && …}, що виводить 0.');

  it('no errors and no React warnings (keys!)', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Кожен <li> у map потребує key={product.id}.');
});
