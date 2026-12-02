import { createRoot } from 'react-dom/client';

interface Product {
  id: number;
  name: string;
  price: number;
  inStock: boolean;
}

const products: Product[] = [
  { id: 3, name: 'Wireless Mouse M2', price: 499, inStock: true },
  { id: 7, name: 'Gadgetly Pods 2', price: 2499, inStock: true },
  { id: 2, name: 'Gaming Mouse X7', price: 1299, inStock: false },
  { id: 11, name: 'USB-C Cable 1 m', price: 249, inStock: true },
  { id: 5, name: 'Mechanical Keyboard K8', price: 2199, inStock: true },
  { id: 9, name: 'Phone Case S10', price: 399, inStock: false },
];

interface ProductListProps {
  title: string;
  products: Product[];
  sortByPrice?: boolean;
}

function ProductList({ title }: ProductListProps) {
  // твій код тут
  return (
    <section className="catalog">
      <h2>{title}</h2>
    </section>
  );
}

function App() {
  return (
    <main>
      <ProductList title="Від дешевших" products={products} sortByPrice />
      <ProductList title="Усі товари" products={products} />
      <ProductList title="Планшети" products={[]} />
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
