import { createRoot } from 'react-dom/client';

const product = {
  name: 'Навушники Gadgetly Pods 2',
  price: 2499,
  oldPrice: 2999,
  rating: 4.7,
  reviews: 128,
};

function ProductHero() {
  // твій код тут: заголовок, ціна зі знижкою, рейтинг, кількість і кнопка
  return <p>Тут буде товар</p>;
}

function App() {
  return <ProductHero />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
