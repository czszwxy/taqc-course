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

// твій код тут: async function load() і обробники
