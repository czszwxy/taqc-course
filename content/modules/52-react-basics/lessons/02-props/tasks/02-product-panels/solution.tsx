import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

interface ProductCardProps {
  name: string;
  price: number;
  inStock: boolean;
  badge?: string;
}

function ProductCard({ name, price, inStock, badge }: ProductCardProps) {
  return (
    <article className={inStock ? 'card' : 'card card--out'}>
      {badge && <span className="badge">{badge}</span>}
      <h3>{name}</h3>
      <p className="price">{price} грн</p>
      <button type="button" disabled={!inStock}>
        Додати в кошик
      </button>
      {!inStock && <p className="out">Немає в наявності</p>}
    </article>
  );
}

interface PanelProps {
  title: string;
  children: ReactNode;
}

function Panel({ title, children }: PanelProps) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="panel-body">{children}</div>
    </section>
  );
}

function App() {
  return (
    <main>
      <Panel title="Навушники">
        <ProductCard name="Gadgetly Pods 2" price={2499} inStock badge="Хіт" />
        <ProductCard name="Gadgetly Studio" price={4999} inStock={false} />
      </Panel>
      <Panel title="Аксесуари">
        <ProductCard name="Чохол для Pods" price={399} inStock />
      </Panel>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
