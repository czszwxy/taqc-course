const rows = () => $$('article.row');
const row = (i) => must(rows()[i], `Немає ${i + 1}-го article.row.`);
const less = (i) => must(row(i).querySelector('button[aria-label="Менше"]'), 'Немає кнопки aria-label="Менше".');
const more = (i) => must(row(i).querySelector('button[aria-label="Більше"]'), 'Немає кнопки aria-label="Більше".');
const like = (i) => must(row(i).querySelector('button.like'), 'Немає button.like.');
const state = (i) => [text(row(i).querySelector('output')), text(row(i).querySelector('.total')), less(i).disabled, more(i).disabled];

describe('quantity and like', () => {
  it('starts at 1 with «Менше» disabled', () => {
    expect(state(0)).toEqual(['1', '2499 грн', true, false]);
  }, 'useState(1) і disabled={qty === MIN}.');

  it('«Більше» adds one and updates the total', async () => {
    await click(more(0));
    expect(state(0)).toEqual(['2', '4998 грн', false, false]);
  }, 'onClick={() => setQty((q) => q + 1)} і {qty * price} грн.');

  it('stops at 5 and disables «Більше»', async () => {
    await click(more(0));
    await click(more(0));
    await click(more(0));
    expect(state(0)).toEqual(['5', '12495 грн', false, true]);
    await click(more(0));
    expect(state(0)).toEqual(['5', '12495 грн', false, true]);
  }, 'disabled={qty === MAX} — і кнопка на максимумі вимикається.');

  it('«Менше» goes back down to 1', async () => {
    await click(less(0));
    await click(less(0));
    await click(less(0));
    await click(less(0));
    expect(state(0)).toEqual(['1', '2499 грн', true, false]);
  }, 'onClick={() => setQty((q) => q - 1)} і disabled на 1.');

  it('the like button toggles aria-pressed and its text', async () => {
    expect([like(0).getAttribute('aria-pressed'), text(like(0))]).toEqual(['false', '♡ В обране']);
    await click(like(0));
    expect([like(0).getAttribute('aria-pressed'), text(like(0))]).toEqual(['true', '♥ В обраному']);
    await click(like(0));
    expect([like(0).getAttribute('aria-pressed'), text(like(0))]).toEqual(['false', '♡ В обране']);
  }, 'aria-pressed={liked} і {liked ? \'♥ В обраному\' : \'♡ В обране\'}.');

  it('each row has its own state', async () => {
    await click(more(1));
    await click(like(1));
    expect([state(0), state(1), like(0).getAttribute('aria-pressed'), like(1).getAttribute('aria-pressed')]).toEqual([
      ['1', '2499 грн', true, false],
      ['2', '498 грн', false, false],
      'false',
      'true',
    ]);
  }, 'useState усередині ProductRow — тоді кожен рядок має свою пам\'ять. Стан поза компонентом був би спільним.');

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console.');
});
