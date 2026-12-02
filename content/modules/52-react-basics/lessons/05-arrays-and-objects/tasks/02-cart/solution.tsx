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
    setCart((lines) =>
      lines.some((line) => line.id === item.id)
        ? lines.map((line) => (line.id === item.id ? { ...line, qty: line.qty + 1 } : line))
        : [...lines, { ...item, qty: 1 }],
    );
  }

  function changeQty(id: number, delta: number) {
    setCart((lines) => lines.map((line) => (line.id === id ? { ...line, qty: line.qty + delta } : line)));
  }

  function remove(id: number) {
    setCart((lines) => lines.filter((line) => line.id !== id));
  }

  const count = cart.reduce((sum, line) => sum + line.qty, 0);
  const total = cart.reduce((sum, line) => sum + line.qty * line.price, 0);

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
      {cart.length === 0 ? (
        <p className="empty">Кошик порожній</p>
      ) : (
        <ul className="cart">
          {cart.map((line) => (
            <li key={line.id} data-id={line.id}>
              <span className="name">{line.name}</span>
              <button type="button" aria-label="Менше" disabled={line.qty === 1} onClick={() => changeQty(line.id, -1)}>
                −
              </button>
              <output>{line.qty}</output>
              <button type="button" aria-label="Більше" onClick={() => changeQty(line.id, 1)}>
                +
              </button>
              <span className="line-total">{line.qty * line.price} грн</span>
              <button type="button" className="remove" onClick={() => remove(line.id)}>
                Видалити
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="summary">
        Товарів: {count} · Сума: {total} грн
      </p>
      <button type="button" className="clear" disabled={cart.length === 0} onClick={() => setCart([])}>
        Очистити кошик
      </button>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<Shop />);
