import { useState } from 'react';
import { createRoot } from 'react-dom/client';

interface CatalogItem {
  id: number;
  name: string;
  price: number;
}

interface CartLine extends CatalogItem {
  qty: number;
}

const catalog: CatalogItem[] = [
  { id: 7, name: 'Gadgetly Pods 2', price: 2499 },
  { id: 11, name: 'USB-C Cable 1 m', price: 249 },
  { id: 9, name: 'Phone Case S10', price: 399 },
];

function Shop() {
  const [cart, setCart] = useState<CartLine[]>([]);

  function add(item: CatalogItem) {
    // твій код тут
  }

  return (
    <main>
      <h2>Каталог</h2>
      <ul className="catalog">
        {catalog.map((item) => (
          <li key={item.id}>
            <span className="name">{item.name}</span>
            <span>{item.price} грн</span>
            <button type="button" data-add={item.id} onClick={() => add(item)}>
              Додати
            </button>
          </li>
        ))}
      </ul>

      <h2>Кошик</h2>
      {/* твій код тут: рядки кошика, порожній стан, підсумок, «Очистити кошик» */}
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<Shop />);
