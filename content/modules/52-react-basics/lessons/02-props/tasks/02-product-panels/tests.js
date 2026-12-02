const cards = () => $$('article.card');
const cardOf = (name) => must(cards().find((card) => text(card.querySelector('h3')) === name), `Немає картки з <h3>${name}</h3>.`);

describe('panels and cards', () => {
  it('two panels with their titles', () => {
    expect($$('section.panel').map((panel) => text(panel.querySelector('h2')))).toEqual(['Навушники', 'Аксесуари']);
  }, 'Panel: <section className="panel"><h2>{title}</h2>…</section>.');

  it('the cards sit inside .panel-body (children)', () => {
    const bodies = $$('section.panel .panel-body');
    expect(bodies.map((body) => body.querySelectorAll('article.card').length)).toEqual([2, 1]);
  }, 'Виведи children: <div className="panel-body">{children}</div>.');

  it('names and prices', () => {
    expect(cards().map((card) => [text(card.querySelector('h3')), text(card.querySelector('.price'))])).toEqual([
      ['Gadgetly Pods 2', '2499 грн'],
      ['Gadgetly Studio', '4999 грн'],
      ['Чохол для Pods', '399 грн'],
    ]);
  }, '<h3>{name}</h3> і <p className="price">{price} грн</p>.');

  it('the badge shows only when passed', () => {
    expect(cards().map((card) => (card.querySelector('.badge') ? text(card.querySelector('.badge')) : null))).toEqual(['Хіт', null, null]);
  }, '{badge && <span className="badge">{badge}</span>}');

  it('a product that is out of stock', () => {
    const out = cardOf('Gadgetly Studio');
    expect([out.classList.contains('card--out'), must(out.querySelector('button'), 'У картці немає кнопки.').disabled, text(out.querySelector('.out'))]).toEqual([true, true, 'Немає в наявності']);
    const ok = cardOf('Gadgetly Pods 2');
    expect([ok.classList.contains('card--out'), must(ok.querySelector('button'), 'У картці немає кнопки.').disabled, Boolean(ok.querySelector('.out'))]).toEqual([false, false, false]);
  }, 'className={inStock ? \'card\' : \'card card--out\'}, disabled={!inStock}, {!inStock && <p className="out">…</p>}.');

  it('buttons say «Додати в кошик» and do not send forms', () => {
    expect(cards().map((card) => { const b = card.querySelector('button'); return b ? `${b.type}:${text(b)}` : 'немає'; })).toEqual(['button:Додати в кошик', 'button:Додати в кошик', 'button:Додати в кошик']);
  }, '<button type="button">Додати в кошик</button>');

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Подивися вкладку Console: там і помилки, і попередження React.');
});
