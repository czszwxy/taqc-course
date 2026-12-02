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
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <section>
      {questions.map((item) => {
        const open = item.id === openId;
        return (
          <div key={item.id}>
            <h3>
              <button type="button" aria-expanded={open} aria-controls={`answer-${item.id}`} onClick={() => setOpenId(open ? null : item.id)}>
                {item.question}
              </button>
            </h3>
            <div id={`answer-${item.id}`} hidden={!open}>
              {item.answer}
            </div>
          </div>
        );
      })}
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
