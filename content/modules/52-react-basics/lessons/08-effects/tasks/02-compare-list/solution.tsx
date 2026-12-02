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

function loadIds(): number[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) && parsed.every((id) => typeof id === 'number') ? parsed : [];
  } catch {
    return [];
  }
}

function CompareCatalog() {
  const [ids, setIds] = useState<number[]>(loadIds);
  const [changes, setChanges] = useState(0);
  const [showSaved, setShowSaved] = useState(false);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(ids));
  }, [ids]);

  useEffect(() => {
    document.title = ids.length > 0 ? `Порівняння (${ids.length}) — Gadgetly` : 'Каталог — Gadgetly';
  }, [ids]);

  useEffect(() => {
    if (changes === 0) return;
    setShowSaved(true);
    const timer = setTimeout(() => setShowSaved(false), SAVED_MS);
    return () => clearTimeout(timer);
  }, [changes]);

  function toggle(id: number) {
    setIds((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
    setChanges((n) => n + 1);
  }

  const full = ids.length >= LIMIT;

  return (
    <main>
      <h1>Каталог</h1>
      {full && <p className="limit">Можна порівняти до 3 товарів</p>}
      <ul>
        {products.map((product) => {
          const chosen = ids.includes(product.id);
          return (
            <li key={product.id} data-id={product.id}>
              <span className="name">{product.name}</span>
              <button type="button" className="compare" aria-pressed={chosen} disabled={full && !chosen} onClick={() => toggle(product.id)}>
                {chosen ? 'У порівнянні' : 'Порівняти'}
              </button>
            </li>
          );
        })}
      </ul>
      {showSaved && (
        <p role="status" className="saved">
          Збережено ✓
        </p>
      )}
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<CompareCatalog />);
