# DOM із TypeScript

У модулях про HTML і CSS сторінка була статичною: що написав(ла), те й бачить людина. Тепер до неї додається **скрипт**: він знаходить елементи, читає з них дані й змінює сторінку у відповідь на дії людини. Кожна кнопка «Додати в кошик», кожен лічильник товарів і кожне повідомлення про помилку у формі — це код, що працює з DOM.

## Сторінка як дерево об'єктів

Браузер розбирає HTML і будує **DOM** (Document Object Model) — дерево об'єктів (модуль «Як працює веб»). Кожен тег стає об'єктом з властивостями й методами, а `document` — вхід у це дерево:

```ts
document.title;              // "Каталог — Бібліотека"
document.body;               // <body>
document.documentElement;    // <html>
```

## Знайти елемент

Сайт бібліотеки, картка книжки:

```html
<article class="book" id="book-17" data-isbn="9786175851234" data-copies="3">
  <h2 class="book-title">Тіні забутих предків</h2>
  <button class="reserve">Забронювати</button>
</article>
```

| Метод | Що повертає | Якщо нічого не знайдено |
|---|---|---|
| `document.querySelector('.book-title')` | **перший** елемент за CSS-селектором | `null` |
| `document.querySelectorAll('.book')` | **усі** елементи (NodeList) | порожній NodeList, `length === 0` |
| `document.getElementById('book-17')` | елемент з id — **без** `#` | `null` |
| `button.closest('.book')` | найближчий предок (або сам елемент), що підходить | `null` |

Селектори — ті самі, що в CSS (модуль «CSS і розкладка»): `.class`, `#id`, `[data-copies]`, `article > h2`.

## Типи елементів

TypeScript знає, що `querySelector` може нічого не знайти, тож повертає `Element | null`. А ще він не знає, **який** це елемент:

```ts
const title = document.querySelector('.book-title');        // Element | null
const search = document.querySelector<HTMLInputElement>('#search'); // HTMLInputElement | null
search?.value;                                                  // тепер є .value
```

| Тип | Що має |
|---|---|
| `Element` | найзагальніший: атрибути, `classList`, `textContent` |
| `HTMLElement` | + `hidden`, `dataset`, `focus()`, `style` |
| `HTMLInputElement` | + `value`, `checked`, `disabled` |
| `HTMLButtonElement`, `HTMLFormElement`, `HTMLSelectElement`… | свої властивості кожного тегу |

Для тегу в селекторі TypeScript підбирає тип сам: `document.querySelector('button')` — уже `HTMLButtonElement | null`.

## null — помилка номер один

```text
TypeError: Cannot read properties of null (reading 'textContent')
```

Означає: елемент не знайшли, а код поводиться так, ніби знайшли. Причини майже завжди три: помилка в селекторі (`'book-title'` без крапки, `getElementById('#book-17')` з решіткою), елемента ще немає (скрипт запустився раніше за HTML) або його взагалі немає на цій сторінці.

```ts
const title = document.querySelector('.book-title');
title!.textContent = 'Нова назва';      // «!» каже TypeScript «повір мені» — і падає в браузері
```

Знак `!` (non-null assertion) не перевіряє нічого — він лише вимикає попередження. Чесніше перевірити:

```ts
const title = document.querySelector('.book-title');
if (!title) throw new Error('Немає .book-title на сторінці');
title.textContent = 'Нова назва';        // тут TypeScript уже знає: не null
```

Помилка з назвою елемента в Console набагато зрозуміліша за «Cannot read properties of null».

## Читати дані

```ts
const book = document.querySelector<HTMLElement>('.book');
if (!book) throw new Error('Немає .book');

book.textContent;                 // увесь текст усередині
book.getAttribute('id');          // "book-17" (або null, якщо атрибута немає)
book.dataset.isbn;                // "9786175851234" — data-isbn
Number(book.dataset.copies);      // 3 — dataset завжди дає рядок (або undefined)
book.classList.contains('book');  // true
```

`data-*` атрибути — стандартний спосіб покласти дані для скрипта прямо в HTML: `data-copies` → `dataset.copies`, `data-due-date` → `dataset.dueDate`.

`querySelectorAll` повертає NodeList: у нього є `forEach` і `length`, а для `map` / `filter` перетвори його на масив — `Array.from(list)`.

## Де підключати скрипт

```html
<head>
  <script type="module" src="main.ts"></script>
</head>
```

Модульний скрипт **чекає**, доки браузер прочитає весь HTML, тож усі елементи вже існують. Звичайний `<script src>` у `<head>` запускається одразу, коли тіла сторінки ще немає, — і кожен `querySelector` повертає `null`. (Варіанти: `defer` або скрипт у кінці `<body>`.) У Vite-проєктах пишуть саме `src="main.ts"` — Vite сам перетворює TypeScript на JavaScript, так само як Preview у цих задачах.

> [!TIP]
> Вкладка **Console** під редактором показує все, що скрипт друкує через `console.log`, і помилки, які він кидає. Додай `console.log(lines.length)` — і одразу видно, скільки елементів знайшлося.

> [!QA]
> «Cannot read properties of null» у консолі — класичний баг для звіту: кнопка «нічого не робить», бо скрипт упав ще під час завантаження. Перше, що дивиться і розробник, і тестувальник, — Console.

## Підсумок

- `querySelector` — перший елемент або `null`; `querySelectorAll` — усі (порожній NodeList, якщо нічого); `getElementById` — без `#`.
- `querySelector<HTMLInputElement>(…)` каже TypeScript, який це елемент.
- Перевіряй `null` і кидай зрозумілу помилку замість `!`.
- `textContent`, `value`, `getAttribute`, `dataset` (рядки!), `classList.contains`.
- Скрипт — з `type="module"`: він виконується, коли весь HTML уже є.
