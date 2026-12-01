const dialog = () => must($('#confirm-delete'), 'Немає #confirm-delete.');
const deleteOf = (id) => must($(`#cart-lines li[data-id="${id}"] .delete`), `Немає кнопки «Видалити» для ${id}.`);
const ids = () => $$('#cart-lines li').map((li) => li.dataset.id);
const choose = (value) => must($(`#confirm-delete button[value="${value}"]`), `Немає кнопки ${value} у діалозі.`);

describe('delete with confirmation', () => {
  it('«Видалити» opens the dialog with the product name', async () => {
    await click(deleteOf('p04'));
    expect(dialog().open, 'Діалог має відкритися').toBe(true);
    expect(dialog().matches(':modal'), 'Діалог має бути модальним — showModal(), а не show(): решта сторінки недоступна, Esc закриває.').toBe(true);
    expect(text($('#confirm-text'))).toBe('«USB-C Cable 1 m» зникне з кошика.');
    expect(ids(), 'До підтвердження нічого не видаляється').toEqual(['p11', 'p04', 'p08']);
    expect(dialog().contains(document.activeElement), 'Фокус має бути всередині діалогу — showModal(), а не show().').toBe(true);
  }, 'dialogText.textContent = `«${name}» зникне з кошика.`; dialog.showModal();');

  it('«Скасувати» keeps the product and returns the focus', async () => {
    await click(choose('cancel'));
    expect(dialog().open).toBe(false);
    expect(ids()).toEqual(['p11', 'p04', 'p08']);
    expect(document.activeElement === $('#cart-lines li[data-id="p04"] .delete'), 'Фокус має повернутися на кнопку «Видалити» цього товару.').toBe(true);
  }, "У close: returnValue не 'confirm' — нічого не видаляй, фокус на кнопку, що відкрила діалог.");

  it('«Видалити» in the dialog removes the product', async () => {
    await click(deleteOf('p04'));
    await click(choose('confirm'));
    expect(dialog().open).toBe(false);
    expect(ids()).toEqual(['p11', 'p08']);
    expect(document.activeElement?.id, 'Кнопки вже немає — фокус на заголовок #cart-title.').toBe('cart-title');
  }, "returnValue === 'confirm' → pending.remove(); title.focus();");

  it('an old «confirm» does not delete the next product', async () => {
    await click(deleteOf('p08'));
    dialog().close();
    await settle();
    expect(ids(), 'Діалог закрили без вибору — товар має лишитися').toEqual(['p11', 'p08']);
  }, "Перед showModal(): dialog.returnValue = '' — інакше лишається 'confirm' з минулого разу.");

  it('the script throws no errors', () => {
    expect(pageErrors()).toEqual([]);
  });
});
