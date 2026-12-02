import { useState } from 'react';
import { createRoot } from 'react-dom/client';

const MAX = 500;
const MIN_TEXT = 20;
const RATINGS = ['5', '4', '3', '2', '1'];

interface Review {
  id: number;
  name: string;
  rating: string;
  text: string;
}

type Field = 'name' | 'rating' | 'text';

function ReviewForm() {
  const [name, setName] = useState('');
  const [rating, setRating] = useState('');
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [reviews, setReviews] = useState<Review[]>([]);
  const [status, setStatus] = useState('');

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (name.trim() === '') found.name = "Вкажи ім'я";
    if (rating === '') found.rating = 'Обери оцінку';
    if (text.trim().length < MIN_TEXT) found.text = 'Напиши щонайменше 20 символів';
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setStatus('');
      return;
    }
    setReviews([...reviews, { id: Date.now(), name: name.trim(), rating, text: text.trim() }]);
    setName('');
    setRating('');
    setText('');
    setStatus('Дякуємо за відгук!');
  }

  const invalid = (field: Field) => ({
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${field}-error` : undefined,
  });
  const errorOf = (field: Field) =>
    errors[field] && (
      <p id={`${field}-error`} className="error">
        {errors[field]}
      </p>
    );

  return (
    <main>
      <h1>Відгуки про Gadgetly Pods 2</h1>
      <form noValidate onSubmit={handleSubmit}>
        <label htmlFor="name">Ім'я</label>
        <input id="name" value={name} onChange={(event) => setName(event.target.value)} {...invalid('name')} />
        {errorOf('name')}

        <label htmlFor="rating">Оцінка</label>
        <select id="rating" value={rating} onChange={(event) => setRating(event.target.value)} {...invalid('rating')}>
          <option value="">Оберіть оцінку</option>
          {RATINGS.map((value) => (
            <option key={value} value={value}>
              {value} ★
            </option>
          ))}
        </select>
        {errorOf('rating')}

        <label htmlFor="text">Відгук</label>
        <textarea id="text" maxLength={MAX} value={text} onChange={(event) => setText(event.target.value)} {...invalid('text')} />
        <p id="text-count">
          {text.length} / {MAX}
        </p>
        {errorOf('text')}

        <button type="submit">Надіслати</button>
      </form>
      <p role="status">{status}</p>
      <ul className="reviews">
        {reviews.map((review) => (
          <li key={review.id}>
            <span className="who">
              {review.name} · {review.rating} ★
            </span>
            <p>{review.text}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<ReviewForm />);
