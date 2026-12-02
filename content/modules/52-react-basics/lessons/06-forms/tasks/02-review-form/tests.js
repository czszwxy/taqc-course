const form = () => must($('form'), 'Немає <form>.');
const field = (id) => must($(`#${id}`), `Немає #${id}.`);
// [aria-invalid="true"?, the id it points to (only when that element exists), the error text]. aria-invalid="false" counts as valid.
const errorState = (id) => {
  const el = field(id);
  const describedBy = el.getAttribute('aria-describedby');
  const error = describedBy ? document.getElementById(describedBy) : null;
  return [el.getAttribute('aria-invalid') === 'true' ? 'true' : null, error ? describedBy : null, error ? text(error) : null];
};
const GOOD_TEXT = 'Чистий звук і зручні амбушури, батарея тримає тиждень.';

describe('review form', () => {
  it('the counter follows the text as you type', async () => {
    await type(field('text'), 'Супер');
    expect([field('text').value, text(must($('#text-count'), 'Немає #text-count.'))]).toEqual(['Супер', '5 / 500']);
  }, 'value={text} + onChange={(e) => setText(e.target.value)} і {text.length} / 500.');

  it('an empty form shows all three errors', async () => {
    await clear(field('text'));
    await submit(form());
    expect([errorState('name'), errorState('rating'), errorState('text')]).toEqual([
      ['true', 'name-error', "Вкажи ім'я"],
      ['true', 'rating-error', 'Обери оцінку'],
      ['true', 'text-error', 'Напиши щонайменше 20 символів'],
    ]);
    expect($$('.reviews li').length, 'Відгук з помилками не додається').toBe(0);
  }, 'aria-invalid={errors.name ? true : undefined}, aria-describedby={errors.name ? \'name-error\' : undefined} і <p id="name-error">…</p>.');

  it('the page stays: preventDefault()', async () => {
    let prevented = null;
    document.addEventListener('submit', (event) => { prevented = event.defaultPrevented; }, { once: true });
    await submit(form());
    expect(prevented, 'Без event.preventDefault() браузер перезавантажить сторінку').toBe(true);
  }, 'Перший рядок handleSubmit: event.preventDefault();');

  it('spaces are not a name, 19 characters are not a review', async () => {
    await fill(field('name'), '   ');
    await select(field('rating'), '4');
    await fill(field('text'), 'Звук хороший, ціна!');
    await submit(form());
    expect([errorState('name')[2], errorState('rating'), errorState('text')[2]]).toEqual(["Вкажи ім'я", [null, null, null], 'Напиши щонайменше 20 символів']);
  }, 'Перевіряй name.trim() і text.trim().length < 20. Поле без помилки — без aria-invalid і aria-describedby.');

  it('a valid review is added and the form is cleared', async () => {
    await fill(field('name'), ' Олена ');
    await select(field('rating'), '5');
    await fill(field('text'), GOOD_TEXT);
    await submit(form());
    const items = $$('.reviews li');
    expect(items.map((li) => [text(li.querySelector('.who')), text(li.querySelector('p'))])).toEqual([['Олена · 5 ★', GOOD_TEXT]]);
    expect([field('name').value, field('rating').value, field('text').value, text($('#text-count'))]).toEqual(['', '', '', '0 / 500']);
    expect([errorState('name'), errorState('rating'), errorState('text')]).toEqual([[null, null, null], [null, null, null], [null, null, null]]);
    expect(text(must($('[role="status"]'), 'Немає <p role="status">.'))).toBe('Дякуємо за відгук!');
  }, 'setReviews([...reviews, новий]); setName(\'\'); setRating(\'\'); setText(\'\'); setStatus(\'Дякуємо за відгук!\').');

  it('no errors and no React warnings', () => {
    expect(pageErrors()).toEqual([]);
    expect(pageWarnings()).toEqual([]);
  }, 'Попередження «value prop … without an onChange handler» — поле без onChange не працює.');
});
