import { useState } from 'react';
import { createRoot } from 'react-dom/client';

interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
}

const CATEGORIES = ['Навушники', 'Миші', 'Аксесуари'];

const products: Product[] = [
  { id: 3, name: 'Wireless Mouse M2', category: 'Миші', price: 499 },
  { id: 2, name: 'Gaming Mouse X7', category: 'Миші', price: 1299 },
  { id: 7, name: 'Gadgetly Pods 2', category: 'Навушники', price: 2499 },
  { id: 8, name: 'Gadgetly Studio', category: 'Навушники', price: 4999 },
  { id: 12, name: 'Noise Cancelling Headphones', category: 'Навушники', price: 3999 },
  { id: 11, name: 'USB-C Cable 1 m', category: 'Аксесуари', price: 249 },
  { id: 9, name: 'Phone Case S10', category: 'Аксесуари', price: 399 },
  { id: 14, name: 'Wireless Charger', category: 'Аксесуари', price: 899 },
];

function SearchBox() {
  // твій код тут: props value і onChange
  return (
    <div>
      <label htmlFor="search">Пошук</label>
      <input id="search" />
    </div>
  );
}

function CategoryFilter() {
  // твій код тут: props value і onChange
  return (
    <div>
      <label htmlFor="category">Категорія</label>
      <select id="category">
        <option value="">Усі</option>
      </select>
    </div>
  );
}

function Summary({ shown, total }: { shown: number; total: number }) {
  return (
    <p className="summary">
      Показано {shown} з {total}
    </p>
  );
}

function ProductList({ products }: { products: Product[] }) {
  // твій код тут: список або «Нічого не знайдено»
  return <ul className="products">{products.length}</ul>;
}

function App() {
  // твій код тут: стан запиту й категорії, відфільтрований список, «Скинути фільтри»
  return (
    <main>
      <div className="filters">
        <SearchBox />
        <CategoryFilter />
        <button type="button" className="reset">
          Скинути фільтри
        </button>
      </div>
      <Summary shown={products.length} total={products.length} />
      <ProductList products={products} />
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
