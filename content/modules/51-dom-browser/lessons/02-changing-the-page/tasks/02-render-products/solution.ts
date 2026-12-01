interface Product {
  id: string;
  name: string;
  price: number;
  inStock: boolean;
}

const products: Product[] = [
  { id: 'p04', name: 'Кабель USB-C <1 м>', price: 249, inStock: true },
  { id: 'p01', name: 'Бездротова мишка M2', price: 499, inStock: true },
  { id: 'p02', name: 'Ігрова мишка X7', price: 1299, inStock: false },
  { id: 'p03', name: 'Механічна клавіатура K8', price: 2199, inStock: true },
  { id: 'p14', name: 'Чохол & скло для Phone S10', price: 399, inStock: true },
];

const template = document.querySelector<HTMLTemplateElement>('#product-card');
const list = document.querySelector('#product-list');
const found = document.querySelector('#found');
if (!template || !list || !found) throw new Error('На сторінці немає #product-card, #product-list або #found');
// Після перевірки TypeScript знає: тут не null. Константа зберігає цей тип і всередині функції.
const cardTemplate = template;

function renderCard(product: Product): HTMLLIElement {
  const card = cardTemplate.content.firstElementChild?.cloneNode(true) as HTMLLIElement;
  const name = card.querySelector('.product-name');
  const price = card.querySelector('.product-price');
  const badge = card.querySelector<HTMLElement>('.badge');
  if (!name || !price || !badge) throw new Error('У заготовці бракує .product-name, .product-price або .badge');
  name.textContent = product.name;
  price.textContent = `${product.price} грн`;
  card.dataset.id = product.id;
  card.classList.toggle('product-card--out', !product.inStock);
  badge.hidden = product.inStock;
  return card;
}

list.append(...products.map(renderCard));
found.textContent = `Знайдено: ${products.length}`;
