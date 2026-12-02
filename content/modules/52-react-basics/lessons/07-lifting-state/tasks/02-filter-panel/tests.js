const search = () => must($('#search'), 'Немає input#search.');
const category = () => must($('#category'), 'Немає select#category.');
const ids = () => $$('ul.products li').map((li) => li.dataset.id);
const summary = () => text(must($('.summary'), 'Немає .summary.'));

describe('catalog filter', () => {
  it('starts with everything shown', () => {
    expect([ids(), summary(), search().value, category().value]).toEqual([['3', '2', '7', '8', '12', '11', '9', '14'], 'Показано 8 з 8', '', '']);
  }, 'Спершу query = \'\' і category = \'\' → усі товари.');

  it('the category select lists «Усі» and the categories', () => {
    expect(Array.from(category().options).map((o) => [o.value, text(o)])).toEqual([['', 'Усі'], ['Навушники', 'Навушники'], ['Миші', 'Миші'], ['Аксесуари', 'Аксесуари']]);
  }, '<option value="">Усі</option> і {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}');

  it('search ignores case and outer spaces', async () => {
    await type(search(), '  MOUSE  ');
    expect([ids(), summary()]).toEqual([['3', '2'], 'Показано 2 з 8']);
  }, 'query.trim().toLowerCase() і product.name.toLowerCase().includes(q)');

  it('search and category work together', async () => {
    await fill(search(), 'gaming');
    await select(category(), 'Миші');
    expect([ids(), summary()]).toEqual([['2'], 'Показано 1 з 8']);
    await select(category(), 'Навушники');
    expect([ids(), summary(), text($('.empty'))]).toEqual([[], 'Показано 0 з 8', 'Нічого не знайдено']);
  }, 'Обидві умови: збіг назви && (category === \'\' || p.category === category).');

  it('«Скинути фільтри» clears both fields', async () => {
    await click(must($('button.reset'), 'Немає button.reset.'));
    expect([search().value, category().value, ids().length, summary()]).toEqual(['', '', 8, 'Показано 8 з 8']);
  }, 'Стан у App + керовані поля: setQuery(\'\'); setCategory(\'\') — і поля очистяться самі.');

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console: value без onChange, key у map.');
});
