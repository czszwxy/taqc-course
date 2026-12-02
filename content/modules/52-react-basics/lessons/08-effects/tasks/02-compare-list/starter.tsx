import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

interface Product {
  id: number;
  name: string;
}

const KEY = 'gadgetly:compare';
const LIMIT = 3;
const SAVED_MS = 2000;

const products: Product[] = [
  { id: 3, name: 'Wireless Mouse M2' },
  { id: 7, name: 'Gadgetly Pods 2' },
  { id: 8, name: 'Gadgetly Studio' },
  { id: 12, name: 'Noise Cancelling Headphones' },
  { id: 14, name: 'Wireless Charger' },
];

function CompareCatalog() {
  // твій код тут: стан з localStorage, ефекти для сховища, заголовка й напису «Збережено ✓»
  return (
    <main>
      <h1>Каталог</h1>
      <ul>
        {products.map((product) => (
          <li key={product.id} data-id={product.id}>
            <span className="name">{product.name}</span>
            <button type="button" className="compare">
              Порівняти
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<CompareCatalog />);
