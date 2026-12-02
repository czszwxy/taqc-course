import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

interface ProductCardProps {
  name: string;
  // твій код тут: price, inStock, badge
}

function ProductCard({ name }: ProductCardProps) {
  // твій код тут
  return <article className="card">{name}</article>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  // твій код тут
  return <section className="panel">{title}</section>;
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
