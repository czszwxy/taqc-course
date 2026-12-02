import { useState } from 'react';
import { createRoot } from 'react-dom/client';

interface Question {
  id: string;
  question: string;
  answer: string;
}

const questions: Question[] = [
  { id: 'delivery', question: 'Скільки триває доставка?', answer: 'По Україні — 1–3 дні, у місті — наступного дня.' },
  { id: 'return', question: 'Як повернути товар?', answer: 'Протягом 14 днів у первісному вигляді з чеком.' },
  { id: 'warranty', question: 'Яка гарантія на навушники?', answer: '12 місяців від дня покупки.' },
];

function Faq() {
  // твій код тут
  return (
    <section>
      {questions.map((item) => (
        <h3 key={item.id}>{item.question}</h3>
      ))}
    </section>
  );
}

function App() {
  return (
    <main>
      <h1>Часті питання</h1>
      <Faq />
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('Немає #root');
createRoot(root).render(<App />);
