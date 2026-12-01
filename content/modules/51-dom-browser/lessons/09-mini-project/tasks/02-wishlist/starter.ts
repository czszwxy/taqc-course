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

// твій код тут: wishlist зі сховища, render(), завантаження з API, сердечка й фільтр
