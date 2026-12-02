import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

interface Item {
  id: number;
  name: string;
  qty: number;
  done: boolean;
}

type Filter = 'all' | 'todo' | 'done';
type Field = 'item' | 'qty';

const KEY = 'gadgetly:shopping';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Усі' },
  { id: 'todo', label: 'Треба купити' },
  { id: 'done', label: 'Куплено' },
];

const isItem = (value: unknown): value is Item => {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return typeof item.id === 'number' && typeof item.name === 'string' && typeof item.qty === 'number' && typeof item.done === 'boolean';
};

function loadItems(): Item[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) && parsed.every(isItem) ? parsed : [];
  } catch {
    return [];
  }
}

function ShoppingList() {
  const [items, setItems] = useState<Item[]>(loadItems);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items));
  }, [items]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = name.trim();
    const count = Number(qty);
    const found: Partial<Record<Field, string>> = {};
    if (clean === '') found.item = 'Вкажи, що купити';
    else if (items.some((item) => item.name.toLowerCase() === clean.toLowerCase())) found.item = 'Це вже є у списку';
    if (!Number.isInteger(count) || count < 1) found.qty = 'Кількість — від 1';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const id = items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    setItems([...items, { id, name: clean, qty: count, done: false }]);
    setName('');
    setQty('1');
  }

  const toggle = (id: number) => setItems(items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
  const remove = (id: number) => setItems(items.filter((item) => item.id !== id));

  const shown = items.filter((item) => filter === 'all' || (filter === 'done') === item.done);
  const left = items.filter((item) => !item.done).length;
  const invalid = (field: Field) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${field}-error` : undefined,
  });

  return (
    <main>
      <h1>Список покупок</h1>
      <form noValidate onSubmit={handleSubmit}>
        <div>
          <label htmlFor="item">Що купити</label>
          <input id="item" value={name} onChange={(event) => setName(event.target.value)} {...invalid('item')} />
          {errors.item && (
            <p id="item-error" className="error">
              {errors.item}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="qty">Кількість</label>
          <input id="qty" type="number" min={1} value={qty} onChange={(event) => setQty(event.target.value)} {...invalid('qty')} />
          {errors.qty && (
            <p id="qty-error" className="error">
              {errors.qty}
            </p>
          )}
        </div>
        <button type="submit">Додати</button>
      </form>

      <div role="group" aria-label="Фільтр">
        {FILTERS.map((option) => (
          <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}>
            {option.label}
          </button>
        ))}
      </div>
      <p className="left">Лишилося купити: {left}</p>

      {items.length === 0 && <p className="empty">Список порожній</p>}
      {items.length > 0 && shown.length === 0 && <p className="empty">Тут поки нічого немає</p>}
      {shown.length > 0 && (
        <ul className="items">
          {shown.map((item) => (
            <li key={item.id} data-id={item.id} className={item.done ? 'done' : undefined}>
              <input type="checkbox" id={`done-${item.id}`} checked={item.done} onChange={() => toggle(item.id)} />
              <label htmlFor={`done-${item.id}`}>
                {item.name} × {item.qty}
              </label>
              <button type="button" className="remove" aria-label={`Видалити ${item.name}`} onClick={() => remove(item.id)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<ShoppingList />);
