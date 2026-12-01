interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  inStock: boolean;
}

interface ProductsResponse {
  items: Product[];
  total: number;
}

const API = 'https://api.gadgetly.test/api';
const KEY = 'gadgetly:wishlist';

const list = document.querySelector('#product-list');
const count = document.querySelector('#wishlist-count');
const status = document.querySelector('#status');
const onlyWishlist = document.querySelector<HTMLInputElement>('#only-wishlist');
const template = document.querySelector<HTMLTemplateElement>('#product-item');
if (!list || !count || !status || !onlyWishlist || !template) throw new Error('На сторінці бракує елементів каталогу');

let products: Product[] = [];

const loadWishlist = (): number[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) && parsed.every((id) => typeof id === 'number') ? parsed : [];
  } catch {
    return [];
  }
};

let wishlist: number[] = loadWishlist();

const save = (): void => {
  localStorage.setItem(KEY, JSON.stringify(wishlist));
};

const renderItem = (product: Product): Element => {
  const item = template.content.firstElementChild?.cloneNode(true) as HTMLElement;
  item.dataset.id = String(product.id);
  const name = item.querySelector('.name');
  const price = item.querySelector('.price');
  const wish = item.querySelector('.wish');
  if (name) name.textContent = product.name;
  if (price) price.textContent = `${product.price} грн`;
  wish?.setAttribute('aria-label', `В обране: ${product.name}`);
  wish?.setAttribute('aria-pressed', String(wishlist.includes(product.id)));
  return item;
};

const render = (): void => {
  const visible = onlyWishlist.checked ? products.filter((p) => wishlist.includes(p.id)) : products;
  list.replaceChildren(...visible.map(renderItem));
  count.textContent = String(wishlist.length);
  status.textContent = onlyWishlist.checked && visible.length === 0 ? 'У обраному порожньо' : `Показано: ${visible.length}`;
};

const load = async (): Promise<void> => {
  status.textContent = 'Завантаження…';
  const response = await fetch(`${API}/products?inStock=true`);
  if (!response.ok) {
    status.textContent = 'Не вдалося завантажити товари';
    return;
  }
  products = ((await response.json()) as ProductsResponse).items;
  render();
};

list.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || !event.target.closest('.wish')) return;
  const id = Number(event.target.closest<HTMLElement>('li')?.dataset.id);
  if (!id) return;
  wishlist = wishlist.includes(id) ? wishlist.filter((x) => x !== id) : [...wishlist, id];
  save();
  render();
});

onlyWishlist.addEventListener('change', render);

count.textContent = String(wishlist.length);
void load();
