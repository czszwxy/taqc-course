const qty = () => text(must($('#qty'), 'Немає #qty.'));
const total = () => text(must($('#line-total'), 'Немає #line-total.'));
const clicks = async (el, n) => {
  for (let i = 0; i < n; i++) await click(el);
};

describe('quantity', () => {
  it('starts at 1 with «−» disabled', () => {
    expect([qty(), total(), $('#minus').disabled, $('#plus').disabled]).toEqual(['1', '2499 грн', true, false]);
  }, 'Виклич render() одразу після підключення обробників — щоб «−» був вимкнений від початку.');

  it('«+» adds one and updates the total', async () => {
    await clicks($('#plus'), 2);
    expect([qty(), total(), $('#minus').disabled]).toEqual(['3', '7497 грн', false]);
  }, 'Після кліку: qty + 1, потім render() — текст, сума, disabled.');

  it('stops at 10 and disables «+»', async () => {
    await clicks($('#plus'), 12);
    expect([qty(), total(), $('#plus').disabled]).toEqual(['10', '24990 грн', true]);
  }, 'Math.min(MAX, qty + 1) і plus.disabled = qty === MAX.');

  it('goes back down to 1 and disables «−» again', async () => {
    await clicks($('#minus'), 12);
    expect([qty(), total(), $('#minus').disabled, $('#plus').disabled]).toEqual(['1', '2499 грн', true, false]);
  }, 'Math.max(MIN, qty - 1) і minus.disabled = qty === MIN.');
});

describe('specs disclosure', () => {
  it('opens on click', async () => {
    const toggle = must($('#specs-toggle'), 'Немає #specs-toggle.');
    expect([toggle.getAttribute('aria-expanded'), isHidden($('#specs'))]).toEqual(['false', true]);
    await click(toggle);
    expect([toggle.getAttribute('aria-expanded'), isHidden($('#specs'))], 'Після кліку: aria-expanded="true" і блок видно').toEqual(['true', false]);
  }, "toggle.setAttribute('aria-expanded', 'true'); specs.hidden = false;");

  it('closes on the next click', async () => {
    await click($('#specs-toggle'));
    expect([$('#specs-toggle').getAttribute('aria-expanded'), isHidden($('#specs'))], 'Повторний клік згортає').toEqual(['false', true]);
  }, 'Читай поточний стан з aria-expanded і став протилежний.');
});
