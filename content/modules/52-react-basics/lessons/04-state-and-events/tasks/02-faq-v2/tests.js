const ids = ['delivery', 'return', 'warranty'];
const button = (id) => must($(`h3 button[aria-controls="answer-${id}"]`), `Немає кнопки в <h3> з aria-controls="answer-${id}".`);
const answer = (id) => must($(`#answer-${id}`), `Немає #answer-${id}.`);
const state = () => ids.map((id) => [button(id).getAttribute('aria-expanded'), isHidden(answer(id))]);

describe('FAQ accordion', () => {
  it('all answers start closed', () => {
    expect(state()).toEqual([['false', true], ['false', true], ['false', true]]);
  }, 'useState<string | null>(null), aria-expanded={open}, hidden={!open}.');

  it('a click opens its answer', async () => {
    await click(button('return'));
    expect(state()).toEqual([['false', true], ['true', false], ['false', true]]);
    expect(text(answer('return'))).toBe('Протягом 14 днів у первісному вигляді з чеком.');
  }, 'onClick={() => setOpenId(item.id)} і open = item.id === openId.');

  it('opening another closes the first', async () => {
    await click(button('warranty'));
    expect(state()).toEqual([['false', true], ['false', true], ['true', false]]);
  }, 'Один стан на всі питання — id відкритого. Окремий useState у кожному пункті не знає про інші.');

  it('a click on the open question closes it', async () => {
    await click(button('warranty'));
    expect(state()).toEqual([['false', true], ['false', true], ['false', true]]);
  }, 'setOpenId(open ? null : item.id)');

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console: key у map!');
});
