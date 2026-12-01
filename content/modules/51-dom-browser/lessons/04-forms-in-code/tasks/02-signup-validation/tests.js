const form = () => must($('#signup'), 'Немає #signup.');
const status = () => text(must($('#form-status'), 'Немає #form-status.'));
const field = (id) => must($(`#${id}`), `Немає #${id}.`);
const errorOf = (id) => must($(`#${id}-error`), `Немає #${id}-error.`);
const errorState = (id) => [field(id).getAttribute('aria-invalid') === 'true', isHidden(errorOf(id)) ? '' : text(errorOf(id))];

describe('character counter', () => {
  it('counts characters as you type', async () => {
    await type(field('about'), 'Привіт');
    expect(text($('#about-count'))).toBe('6 / 200');
  }, "about.addEventListener('input', …) → `${about.value.length} / 200`.");
});

describe('sending the form', () => {
  it('an empty form shows every error and focuses the first field', async () => {
    await submit(form());
    expect(status(), 'Статус після порожнього надсилання').toBe('Виправ помилки у формі (3)');
    expect([errorState('email'), errorState('password'), errorState('confirm')]).toEqual([
      [true, 'Вкажи email'],
      [true, 'Придумай пароль'],
      [true, 'Повтори пароль'],
    ]);
    expect(document.activeElement?.id, 'Фокус має бути на першому полі з помилкою.').toBe('email');
  }, 'preventDefault(), потім checkValidity() для кожного поля; повідомлення — data-missing, коли validity.valueMissing.');

  it('wrong values show their own messages', async () => {
    await fill(field('email'), 'olena@');
    await fill(field('password'), 'short');
    await fill(field('confirm'), 'short');
    await submit(form());
    expect(status()).toBe('Виправ помилки у формі (2)');
    expect([errorState('email'), errorState('password'), errorState('confirm')]).toEqual([
      [true, 'Email має виглядати як name@example.com'],
      [true, 'Пароль має містити щонайменше 8 символів'],
      [false, ''],
    ]);
  }, 'Не порожнє, але неправильне — data-invalid. Поле без помилки: без aria-invalid і з прихованим блоком.');

  it('passwords that do not match', async () => {
    await fill(field('email'), 'olena@example.com');
    await fill(field('password'), 'longpassword1');
    await fill(field('confirm'), 'longpassword2');
    await submit(form());
    expect(status()).toBe('Виправ помилки у формі (1)');
    expect([errorState('email'), errorState('password'), errorState('confirm')]).toEqual([[false, ''], [false, ''], [true, 'Паролі не збігаються']]);
    expect(document.activeElement?.id).toBe('confirm');
  }, "confirm.setCustomValidity(confirm.value === password.value ? '' : 'Паролі не збігаються') — до checkValidity().");

  it('a valid form: success message, form cleared', async () => {
    await type(field('about'), 'Люблю гаджети');
    await fill(field('confirm'), 'longpassword1');
    await submit(form());
    expect(status()).toBe('Акаунт для olena@example.com створено!');
    expect([errorState('email'), errorState('password'), errorState('confirm')]).toEqual([[false, ''], [false, ''], [false, '']]);
    expect([field('email').value, field('about').value, text($('#about-count'))], 'Форму очищено, лічильник 0 / 200').toEqual(['', '', '0 / 200']);
  }, 'Не забудь setCustomValidity(\'\') — інакше confirm лишиться невалідним; після успіху form.reset() і оновлення лічильника.');

  it('Enter in a field sends the form too', async () => {
    await press('Enter', field('email'));
    expect(status()).toBe('Виправ помилки у формі (3)');
  }, 'Обробник — на submit форми, а не на click кнопки.');

  it('the page stays: the submit handler calls preventDefault()', async () => {
    let prevented = null;
    // The page's own handler runs on the form; this listener on document sees its decision before anything else.
    document.addEventListener('submit', (event) => { prevented = event.defaultPrevented; }, { once: true });
    await submit(form());
    expect(prevented, 'Без event.preventDefault() браузер відправить форму й перезавантажить сторінку — повідомлення зникнуть.').toBe(true);
  }, 'Перший рядок обробника submit: event.preventDefault();');

  it('the script throws no errors', () => {
    expect(pageErrors()).toEqual([]);
  });
});
