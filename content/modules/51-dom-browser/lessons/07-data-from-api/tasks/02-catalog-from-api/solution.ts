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

const category = document.querySelector<HTMLSelectElement>('#category');
const status = document.querySelector('#status');
const retry = document.querySelector<HTMLButtonElement>('#retry');
const list = document.querySelector('#product-list');
const template = document.querySelector<HTMLTemplateElement>('#product-item');
if (!category || !status || !retry || !list || !template) throw new Error('На сторінці бракує елементів каталогу');

const renderItem = (product: Product): Element => {
  const item = template.content.firstElementChild?.cloneNode(true) as Element;
  const name = item.querySelector('.name');
  const price = item.querySelector('.price');
  if (name) name.textContent = product.name;
  if (price) price.textContent = `${product.price} грн`;
  return item;
};

const load = async (): Promise<void> => {
  status.textContent = 'Завантаження…';
  list.setAttribute('aria-busy', 'true');
  retry.hidden = true;
  const params = new URLSearchParams({ inStock: 'true' });
  if (category.value) params.set('category', category.value);
  try {
    const response = await fetch(`${API}/products?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as ProductsResponse;
    list.replaceChildren(...data.items.map(renderItem));
    status.textContent = data.items.length === 0 ? 'Нічого не знайдено' : `Знайдено: ${data.items.length}`;
  } catch {
    list.replaceChildren();
    status.textContent = 'Не вдалося завантажити товари';
    retry.hidden = false;
  } finally {
    list.setAttribute('aria-busy', 'false');
  }
};

category.addEventListener('change', () => void load());
retry.addEventListener('click', () => void load());
void load();
