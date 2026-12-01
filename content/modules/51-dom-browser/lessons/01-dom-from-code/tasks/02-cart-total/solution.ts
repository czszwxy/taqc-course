// Рядки кошика: у кожного є data-price і data-qty.
const lines = document.querySelectorAll<HTMLLIElement>('.cart-line');
const countOutput = document.querySelector('#items-count');
const totalOutput = document.querySelector('#cart-total');
const freeDelivery = document.querySelector<HTMLElement>('#free-delivery');
if (!countOutput || !totalOutput || !freeDelivery) throw new Error('На сторінці немає #items-count, #cart-total або #free-delivery');

const FREE_DELIVERY_FROM = 3000;
let items = 0;
let total = 0;
lines.forEach((line) => {
  const price = Number(line.dataset.price);
  const qty = Number(line.dataset.qty);
  items += qty;
  total += price * qty;
});

countOutput.textContent = String(items);
totalOutput.textContent = `${total} грн`;
freeDelivery.hidden = total < FREE_DELIVERY_FROM;
