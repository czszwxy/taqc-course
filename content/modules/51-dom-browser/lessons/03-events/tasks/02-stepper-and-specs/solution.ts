const PRICE = 2499;
const MIN = 1;
const MAX = 10;

const minus = document.querySelector<HTMLButtonElement>('#minus');
const plus = document.querySelector<HTMLButtonElement>('#plus');
const qtyOutput = document.querySelector('#qty');
const totalOutput = document.querySelector('#line-total');
const toggle = document.querySelector<HTMLButtonElement>('#specs-toggle');
const specs = document.querySelector<HTMLElement>('#specs');
if (!minus || !plus || !qtyOutput || !totalOutput || !toggle || !specs) throw new Error('На сторінці бракує елементів');

let qty = MIN;

// Стрілкова функція після перевірки: TypeScript пам'ятає, що елементи не null.
const render = (): void => {
  qtyOutput.textContent = String(qty);
  totalOutput.textContent = `${qty * PRICE} грн`;
  minus.disabled = qty === MIN;
  plus.disabled = qty === MAX;
};

minus.addEventListener('click', () => {
  qty = Math.max(MIN, qty - 1);
  render();
});
plus.addEventListener('click', () => {
  qty = Math.min(MAX, qty + 1);
  render();
});

toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') === 'true';
  toggle.setAttribute('aria-expanded', String(!open));
  specs.hidden = open;
});

render();
