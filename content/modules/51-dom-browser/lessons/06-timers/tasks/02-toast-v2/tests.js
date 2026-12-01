const toast = () => must($('#toast'), 'Немає #toast.');
const add = (name) => must($(`.add[data-name="${name}"]`), `Немає кнопки для ${name}.`);
const state = () => [!isHidden(toast()), text(toast())];

describe('toast', () => {
  it('a click shows the message', async () => {
    expect(isHidden(toast()), 'До кліку повідомлення сховане.').toBe(true);
    await click(add('Phone Mini'));
    expect(state()).toEqual([true, '«Phone Mini» додано в кошик']);
  }, 'toast.textContent = `«${name}» додано в кошик`; toast.hidden = false;');

  it('it hides after exactly 3 seconds', async () => {
    await tick(2999);
    expect(state()[0], 'О 2999 мс повідомлення ще видно').toBe(true);
    await tick(1);
    expect(state()[0], 'О 3000 мс — сховане').toBe(false);
  }, 'setTimeout(() => { toast.hidden = true; }, 3000)');

  it('a new click restarts the 3 seconds', async () => {
    await click(add('Phone S10'));
    await tick(2000);
    await click(add('Phone Case S10'));
    expect(state()).toEqual([true, '«Phone Case S10» додано в кошик']);
    await tick(2000);
    expect(state()[0], 'Старий таймер сховав нове повідомлення — потрібен clearTimeout').toBe(true);
    await tick(1000);
    expect(state()[0]).toBe(false);
  }, 'clearTimeout(hideTimer) перед новим setTimeout.');
});
