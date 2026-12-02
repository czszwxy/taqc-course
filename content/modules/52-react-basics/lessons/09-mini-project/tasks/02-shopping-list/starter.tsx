import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

interface Item {
  id: number;
  name: string;
  qty: number;
  done: boolean;
}

type Filter = 'all' | 'todo' | 'done';

const KEY = 'gadgetly:shopping';

function ShoppingList() {
  // твій код тут: стан, перевірка форми, дії, фільтр, збереження
  return (
    <main>
      <h1>Список покупок</h1>
      <form noValidate>
        <div>
          <label htmlFor="item">Що купити</label>
          <input id="item" />
        </div>
        <div>
          <label htmlFor="qty">Кількість</label>
          <input id="qty" type="number" min={1} defaultValue={1} />
        </div>
        <button type="submit">Додати</button>
      </form>
      <p className="empty">Список порожній</p>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<ShoppingList />);
