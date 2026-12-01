interface CartLine {
  id: string;
  qty: number;
}

const KEY = 'gadgetly:cart';
const catalog = document.querySelector('#catalog');
const countOutput = document.querySelector('#cart-count');
const totalOutput = document.querySelector('#cart-total');
const clearButton = document.querySelector('#clear-cart');
if (!catalog || !countOutput || !totalOutput || !clearButton) throw new Error('На сторінці бракує елементів кошика');

const isCart = (value: unknown): value is CartLine[] =>
  Array.isArray(value) && value.every((line) => typeof line?.id === 'string' && typeof line?.qty === 'number');

const load = (): CartLine[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return isCart(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const priceOf = (id: string): number => Number(document.querySelector<HTMLElement>(`.add[data-id="${id}"]`)?.dataset.price ?? 0);

let cart: CartLine[] = load();

const save = (): void => {
  localStorage.setItem(KEY, JSON.stringify(cart));
};

const render = (): void => {
  countOutput.textContent = String(cart.reduce((sum, line) => sum + line.qty, 0));
  totalOutput.textContent = `${cart.reduce((sum, line) => sum + line.qty * priceOf(line.id), 0)} грн`;
};

catalog.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const id = event.target.closest<HTMLElement>('.add')?.dataset.id;
  if (!id) return;
  const exists = cart.some((line) => line.id === id);
  cart = exists ? cart.map((line) => (line.id === id ? { ...line, qty: line.qty + 1 } : line)) : [...cart, { id, qty: 1 }];
  save();
  render();
});

clearButton.addEventListener('click', () => {
  cart = [];
  save();
  render();
});

render();
