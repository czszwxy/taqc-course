import { useState } from 'react';
import { createRoot } from 'react-dom/client';

const MIN = 1;
const MAX = 5;

interface ProductRowProps {
  name: string;
  price: number;
}

function ProductRow({ name, price }: ProductRowProps) {
  // твій код тут: стан кількості й «обраного», обробники, disabled і aria-pressed
  return (
    <article className="row">
      <h3>{name}</h3>
      <div className="stepper">
        <button type="button" aria-label="Менше">−</button>
        <output>{MIN}</output>
        <button type="button" aria-label="Більше">+</button>
      </div>
      <p className="total">{price} грн</p>
      <button type="button" className="like">♡ В обране</button>
    </article>
  );
}

function App() {
  return (
    <main>
      <ProductRow name="Gadgetly Pods 2" price={2499} />
      <ProductRow name="USB-C Cable 1 m" price={249} />
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
