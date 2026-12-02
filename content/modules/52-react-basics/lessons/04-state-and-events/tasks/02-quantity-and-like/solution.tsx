import { useState } from 'react';
import { createRoot } from 'react-dom/client';

const MIN = 1;
const MAX = 5;

interface ProductRowProps {
  name: string;
  price: number;
}

function ProductRow({ name, price }: ProductRowProps) {
  const [qty, setQty] = useState(MIN);
  const [liked, setLiked] = useState(false);
  return (
    <article className="row">
      <h3>{name}</h3>
      <div className="stepper">
        <button type="button" aria-label="Менше" disabled={qty === MIN} onClick={() => setQty((q) => q - 1)}>
          −
        </button>
        <output>{qty}</output>
        <button type="button" aria-label="Більше" disabled={qty === MAX} onClick={() => setQty((q) => q + 1)}>
          +
        </button>
      </div>
      <p className="total">{qty * price} грн</p>
      <button type="button" className="like" aria-pressed={liked} onClick={() => setLiked(!liked)}>
        {liked ? '♥ В обраному' : '♡ В обране'}
      </button>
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
