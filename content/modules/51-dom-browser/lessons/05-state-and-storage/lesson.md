# Стан і localStorage

Поки сторінка проста, можна змінювати DOM прямо в обробниках. Але щойно даних більше — кошик, фільтри, обране — DOM перетворюється на єдине місце, де лежить правда, і кожен обробник мусить пам'ятати, що ще оновити. Звідси баги «лічильник показує 3, а в списку 2». Рішення — **стан** окремо від сторінки.

## Стан і render()

Список «Прочитати пізніше» в бібліотеці:

```ts
interface ReadingState {
  bookIds: string[];
}

let state: ReadingState = { bookIds: [] };

function render(): void {
  counter.textContent = String(state.bookIds.length);
  document.querySelectorAll<HTMLButtonElement>('.save-book').forEach((button) => {
    button.setAttribute('aria-pressed', String(state.bookIds.includes(button.dataset.id ?? '')));
  });
}

function toggleBook(id: string): void {
  state = {
    bookIds: state.bookIds.includes(id) ? state.bookIds.filter((b) => b !== id) : [...state.bookIds, id],
  };
  save();
  render();
}
```

Правило одне: **обробники змінюють стан, а сторінку малює лише `render()`**. Тоді лічильник і кнопки не можуть розійтися — їх малює одна функція з одних даних.

## localStorage

`localStorage` — сховище браузера для твого сайту (окреме для кожного origin), що переживає перезавантаження й закриття вкладки:

```ts
localStorage.setItem('library:theme', 'dark');
localStorage.getItem('library:theme');   // "dark" — або null, якщо ключа немає
localStorage.removeItem('library:theme');
```

Зберігає **лише рядки**. Об'єкти й масиви — через JSON:

```ts
const KEY = 'library:reading-list';

function save(): void {
  localStorage.setItem(KEY, JSON.stringify(state.bookIds));
}
```

Ключі з префіксом (`library:…`) не перетнуться з ключами інших частин сайту.

## Читати обережно

Те, що лежить у сховищі, могло бути записане старою версією сайту, іншим кодом або людиною в DevTools. `JSON.parse` на зламаному рядку **кидає помилку**, і без захисту весь скрипт падає ще до першого рендеру:

```ts
function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function load(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return isStringArray(parsed) ? parsed : [];
  } catch {
    return [];                               // зламаний JSON — починаємо з порожнього
  }
}
```

Це `unknown` і type guards з модуля «TypeScript: типи й дані»: дані ззовні спершу перевіряють, потім довіряють.

## sessionStorage і межі

| | localStorage | sessionStorage |
|---|---|---|
| Живе | доки не очистять | доки відкрита вкладка |
| Бачать | усі вкладки сайту | лише ця вкладка |
| Розмір | кілька МБ на origin | так само |

> [!WARNING]
> Не клади в localStorage паролі, номери карток і токени доступу: будь-який скрипт на сторінці (зокрема чужий, через XSS) прочитає їх. Токени сесій сервер тримає в cookie з `HttpOnly`, до якої JavaScript не має доступу.

> [!TIP]
> У Preview цих задач localStorage живе, поки відкрита задача: **↻ Reload** відкриває сторінку знову зі збереженими даними — як повернення на сайт, а **🗑 Clear storage** очищає сховище. Check сам перевіряє кілька «візитів»: першого, з уже збереженими даними й зі зламаними.

> [!QA]
> Тест «повернення на сайт»: зміни налаштування, перезавантаж сторінку — збереглося? Потім у DevTools → Application → Local Storage зіпсуй значення вручну (`{oops`) і перезавантаж: сторінка має відкритися з типовими налаштуваннями, а не впасти.

## Підсумок

- Стан — один об'єкт; обробники змінюють стан, `render()` малює сторінку.
- `localStorage.setItem / getItem / removeItem` — лише рядки; об'єкти — через `JSON.stringify` / `JSON.parse`.
- Читай обережно: `try / catch` для зламаного JSON і перевірка форми (type guard) для чужих даних.
- Ключі з префіксом; секрети — ніколи в localStorage.
