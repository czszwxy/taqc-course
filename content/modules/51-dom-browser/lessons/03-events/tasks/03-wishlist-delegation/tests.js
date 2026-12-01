const items = () => $$('#wishlist li').map((li) => li.dataset.id);
const count = () => text(must($('#wishlist-count'), 'Немає #wishlist-count.'));
const removeOf = (id) => must($(`#wishlist li[data-id="${id}"] .remove`), `Немає кнопки ✕ для ${id}.`);

describe('removing items', () => {
  it('✕ removes its item and updates the count', async () => {
    await click(removeOf('p03'));
    expect(items(), 'Товари, що лишилися').toEqual(['p11', 'p08']);
    expect(count()).toBe('2');
  }, "event.target.closest('.remove') → button.closest('li').remove(), потім порахуй li.");

  it('a click on the name removes nothing', async () => {
    await click($('#wishlist li[data-id="p11"] .name'));
    expect(items()).toEqual(['p11', 'p08']);
  }, "Якщо closest('.remove') дав null — клікнули не по кнопці: return.");

  it('a click on the icon inside ✕ also works', async () => {
    await click(must($('#wishlist li[data-id="p08"] .remove span'), 'Немає значка в кнопці.'));
    expect(items()).toEqual(['p11']);
    expect(count()).toBe('1');
  }, "event.target — це <span> усередині кнопки. closest('.remove') знаходить саму кнопку.");

  it('works for an item added after the script started', async () => {
    const li = document.createElement('li');
    li.dataset.id = 'p12';
    li.innerHTML = '<span class="name">Noise Cancelling Headphones</span> <button type="button" class="remove" aria-label="Прибрати"><span aria-hidden="true">✕</span></button>';
    $('#wishlist').append(li);
    await click(removeOf('p12'));
    expect(items(), 'Кнопка нового товару не спрацювала — обробник має бути на #wishlist, а не на кожній кнопці').toEqual(['p11']);
  }, 'Делегування: один обробник на списку бачить кліки і по кнопках, яких ще не було.');

  it('the empty message shows when the last item is gone', async () => {
    expect(isHidden($('#empty')), 'Поки є товари, повідомлення сховане.').toBe(true);
    await click(removeOf('p11'));
    expect([items().length, count(), isHidden($('#empty'))]).toEqual([0, '0', false]);
  }, 'empty.hidden = left > 0;');
});
