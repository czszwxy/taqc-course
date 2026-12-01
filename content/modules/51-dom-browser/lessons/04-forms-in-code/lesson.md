# Форми в коді

У модулі HTML форми перевіряв браузер: `required`, `type="email"`, `min`, бульбашка з підказкою. Цього досить для простої форми, але реальні продукти хочуть більше: власні тексти помилок поруч із полем, перевірку двох полів разом («паролі не збігаються»), підсумок помилок, надсилання без перезавантаження сторінки. Усе це — код, що працює разом з вбудованою перевіркою, а не замість неї.

## submit і preventDefault

Форма реєстрації на конференцію:

```ts
const form = document.querySelector<HTMLFormElement>('#register');
if (!form) throw new Error('Немає #register');

form.addEventListener('submit', (event) => {
  event.preventDefault();                 // без цього сторінка перезавантажиться
  const data = new FormData(form);
  const name = String(data.get('name') ?? '');
  console.log('Реєстрація:', name);
});
```

Слухай саме `submit` форми, а не `click` кнопки: форму надсилають і клавішею Enter у полі.

`FormData` збирає всі поля з атрибутом `name`; `data.get('name')` повертає `FormDataEntryValue | null`, тож рядок отримуєш через `String(...)`. Окреме поле — `form.elements.namedItem('name')` або звичайний `querySelector`.

## Перевірка в коді: novalidate + checkValidity

```html
<form id="register" novalidate>
```

`novalidate` вимикає бульбашки браузера, але **не** саму перевірку: атрибути `required`, `type`, `pattern` працюють і далі, а код читає їх результат:

```ts
const email = document.querySelector<HTMLInputElement>('#email');
email.checkValidity();          // true / false
email.validity.valueMissing;    // порожнє обов'язкове поле
email.validity.typeMismatch;    // не схоже на email / URL
email.validity.patternMismatch; // не відповідає pattern
form.checkValidity();           // усі поля разом
```

Так перевірку описує HTML, а код лише показує помилки по-своєму.

> [!NOTE]
> `minlength` і `maxlength` браузер позначає лише для тексту, набраного з клавіатури, а не вставленого скриптом. Якщо довжину треба перевіряти завжди, надійніше `pattern=".{8,}"` — або перевірка довжини в коді.

## Перевірка двох полів: setCustomValidity

```ts
const seats = document.querySelector<HTMLInputElement>('#seats');
const guests = document.querySelector<HTMLInputElement>('#guests');

guests.setCustomValidity(Number(guests.value) > Number(seats.value) ? 'Гостей більше, ніж місць' : '');
```

Непорожній рядок робить поле невалідним (`validity.customError`), порожній — знімає помилку. Тепер `checkValidity()` і `:invalid` враховують і цю перевірку.

## Показати помилку доступно

Текст помилки — поруч із полем і **зв'язаний** з ним, щоб екранний читач його прочитав:

```html
<input id="email" type="email" required aria-describedby="email-error">
<p id="email-error" class="error" hidden></p>
```

```ts
function showError(input: HTMLInputElement, message: string): void {
  const error = document.getElementById(`${input.id}-error`);
  if (!error) return;
  error.textContent = message;
  error.hidden = message === '';
  input.setAttribute('aria-invalid', String(message !== ''));
}
```

Після невдалого надсилання — підсумок у елементі з `role="alert"` (його зачитують одразу) і **фокус на першому полі з помилкою**: людина з клавіатурою чи читачем одразу там, де треба виправити.

## input, change, reset

| Подія | Коли |
|---|---|
| `input` | після кожного символу — лічильник, пошук, підказки |
| `change` | коли значення «підтверджене»: поле втратило фокус, обрано варіант у select чи checkbox |
| `reset` | форму скинуто (`form.reset()` чи кнопка type="reset") |

```ts
bio.addEventListener('input', () => {
  counter.textContent = `${bio.value.length} / ${bio.maxLength}`;
});
```

> [!QA]
> Чек-лист форми з кодом: порожнє надсилання (всі помилки, фокус на першому полі), кожна помилка окремо, виправлення одного поля прибирає лише його помилку, Enter у полі теж надсилає форму, повідомлення читаються екранним читачем (aria-describedby, role="alert").

## Підсумок

- Слухай `submit` форми й викликай `event.preventDefault()`.
- `novalidate` + `checkValidity()` / `validity`: правила в HTML, показ помилок — у коді.
- `setCustomValidity('текст')` — власна помилка, `setCustomValidity('')` — зняти.
- Помилка поруч із полем: `aria-describedby`, `aria-invalid`; підсумок — `role="alert"`; фокус — на перше поле з помилкою.
- `input` — на кожен символ, `change` — на підтверджене значення.
