import { createRoot } from 'react-dom/client';

const product = {
  name: 'Навушники Gadgetly Pods 2',
  price: 2499,
  oldPrice: 2999,
  rating: 4.7,
  reviews: 128,
};

const MAX_RATING = 5;
const PERCENT = 100;

function ProductHero() {
  const discount = Math.round((1 - product.price / product.oldPrice) * PERCENT);
  const starsWidth = `${(product.rating / MAX_RATING) * PERCENT}%`;
  return (
    <section className="hero">
      <h1>{product.name}</h1>
      <p className="price">
        {product.price} грн <s>{product.oldPrice} грн</s>
        <span className="discount">-{discount}%</span>
      </p>
      <div className="rating">
        <div className="stars-track">
          <div className="stars" style={{ width: starsWidth }} />
        </div>
        <span>
          {product.rating} ★ · {product.reviews} відгуків
        </span>
      </div>
      <label htmlFor="qty">Кількість</label>
      <input id="qty" type="number" min={1} defaultValue={1} />
      <button type="button" className="buy">
        Купити
      </button>
    </section>
  );
}

function App() {
  return <ProductHero />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
