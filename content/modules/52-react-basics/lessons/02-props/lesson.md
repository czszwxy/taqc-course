# Props і композиція

Компонент з уроку 1 завжди показує ту саму книжку. Щоб одна функція малювала **будь-яку** книжку, їй передають дані — **props** (properties). Це як аргументи функції, тільки записані атрибутами JSX.

## Передати й прочитати

```tsx
<BookCard title="Тигролови" author="Іван Багряний" year={1944} />
```

React збирає атрибути в один об'єкт і передає його першим аргументом:

```tsx
interface BookCardProps {
  title: string;
  author: string;
  year: number;
}

function BookCard({ title, author, year }: BookCardProps) {
  return (
    <article className="book">
      <h3>{title}</h3>
      <p>
        {author}, {year}
      </p>
    </article>
  );
}
```

- Рядки — у лапках (`title="…"`), усе інше — у дужках: `year={1944}`, `available={false}`.
- `{ title, author, year }` — деструктуризація об'єкта props, як у модулі про TypeScript.
- Інтерфейс описує, що компонент очікує. Передав(ла) число замість рядка чи забув(ла) обов'язковий prop — TypeScript підкреслить місце **виклику**: помилка видно ще до запуску.

## Необов'язкові props і значення за замовчуванням

```tsx
interface NewsCardProps {
  title: string;
  tag?: string;
  featured?: boolean;
}

function NewsCard({ title, tag = 'Новини', featured = false }: NewsCardProps) {
  return (
    <article className={featured ? 'news news--featured' : 'news'}>
      <span className="tag">{tag}</span>
      <h3>{title}</h3>
    </article>
  );
}

<NewsCard title="Погода на вихідні" featured />;
```

`featured` без значення — те саме, що `featured={true}`.

## children: вміст між тегами

Що написано між відкривальним і закривальним тегом компонента, приходить у prop `children`:

```tsx
import type { ReactNode } from 'react';

interface ShelfProps {
  title: string;
  children: ReactNode;
}

function Shelf({ title, children }: ShelfProps) {
  return (
    <section className="shelf">
      <h2>{title}</h2>
      <div className="shelf-books">{children}</div>
    </section>
  );
}

<Shelf title="Класика">
  <BookCard title="Кобзар" author="Тарас Шевченко" year={1840} />
  <BookCard title="Тіні забутих предків" author="Михайло Коцюбинський" year={1911} />
</Shelf>;
```

`ReactNode` — тип «усе, що React уміє показати»: текст, числа, елементи, масиви елементів. Так будують обгортки: картки, панелі, модальні вікна, макет сторінки.

## Props — лише для читання

Компонент **не змінює** свої props: `title = title.toUpperCase()` чи `props.year++` — заборонено. Props належать батькові: він передав значення, і лише він може передати інше. Якщо компоненту треба щось змінювати самому — це **стан** (урок 4).

Дані в React течуть **згори вниз**: App → полиця → картка. Це робить сторінку передбачуваною: щоб зрозуміти, що показує картка, досить подивитися, що їй передали.

> [!TIP]
> Як ділити сторінку на компоненти? Обведи на макеті прямокутниками частини, що повторюються або мають одну роботу: картка, ціна, панель, шапка. Кожен прямокутник — кандидат у компонент. Документація React називає це «Thinking in React».

## Типові помилки

- `price="2499"` — це рядок; число передають `price={2499}`, інакше TypeScript підкаже.
- Компонент з малої літери (`function bookCard`) React сприйме як невідомий HTML-тег.
- `children` забули вивести — вміст між тегами просто зникає.

> [!QA]
> Компоненти з props легко тестувати по одному: передав різні props — перевірив, що показано (наприклад, `inStock={false}` → кнопка вимкнена). Межові значення з модуля про тест-дизайн працюють і тут: порожній рядок, 0, дуже довга назва.

## Підсумок

- Props — атрибути JSX, зібрані в об'єкт-аргумент; типізуй їх інтерфейсом.
- Рядки в лапках, решта — у `{ }`; prop без значення = `true`.
- Необов'язкові props — `?` у типі й значення за замовчуванням у деструктуризації.
- `children` — вміст між тегами, тип `ReactNode`.
- Props лише для читання; дані йдуть згори вниз.
