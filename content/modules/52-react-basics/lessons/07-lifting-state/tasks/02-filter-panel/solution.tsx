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

interface FieldProps {
  value: string;
  onChange: (value: string) => void;
}

function SearchBox({ value, onChange }: FieldProps) {
  return (
    <div>
      <label htmlFor="search">Пошук</label>
      <input id="search" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function CategoryFilter({ value, onChange }: FieldProps) {
  return (
    <div>
      <label htmlFor="category">Категорія</label>
      <select id="category" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Усі</option>
        {CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {category}
          </option>
        ))}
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
  if (products.length === 0) return <p className="empty">Нічого не знайдено</p>;
  return (
    <ul className="products">
      {products.map((product) => (
        <li key={product.id} data-id={product.id}>
          <span>{product.name}</span>
          <span>{product.price} грн</span>
        </li>
      ))}
    </ul>
  );
}

function App() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const q = query.trim().toLowerCase();
  const shown = products.filter((product) => product.name.toLowerCase().includes(q) && (category === '' || product.category === category));

  function reset() {
    setQuery('');
    setCategory('');
  }

  return (
    <main>
      <div className="filters">
        <SearchBox value={query} onChange={setQuery} />
        <CategoryFilter value={category} onChange={setCategory} />
        <button type="button" className="reset" onClick={reset}>
          Скинути фільтри
        </button>
      </div>
      <Summary shown={shown.length} total={products.length} />
      <ProductList products={shown} />
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
