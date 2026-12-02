import { useState } from 'react';
import { createRoot } from 'react-dom/client';

const MAX = 500;
const MIN_TEXT = 20;

interface Review {
  name: string;
  rating: string;
  text: string;
}

function ReviewForm() {
  const [reviews, setReviews] = useState<Review[]>([]);
  // твій код тут: стан полів, помилок і повідомлення, handleSubmit

  return (
    <main>
      <h1>Відгуки про Gadgetly Pods 2</h1>
      <form noValidate>
        <label htmlFor="name">Ім'я</label>
        <input id="name" />

        <label htmlFor="rating">Оцінка</label>
        <select id="rating">
          <option value="">Оберіть оцінку</option>
        </select>

        <label htmlFor="text">Відгук</label>
        <textarea id="text" maxLength={MAX} />

        <button type="submit">Надіслати</button>
      </form>
      <ul className="reviews">
        {reviews.map((review, index) => (
          <li key={index}>{review.text}</li>
        ))}
      </ul>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<ReviewForm />);
