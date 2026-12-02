# Форми в React: керовані поля

У модулі про DOM форма читала значення з полів у момент надсилання. У React поширеніший інший підхід: значення поля живе **у стані**, а поле лише показує його. Таке поле називають **керованим** (controlled).

## Кероване поле

Форма записи на кулінарний майстер-клас:

```tsx
function SignUp() {
  const [name, setName] = useState('');
  return (
    <>
      <label htmlFor="name">Ім'я</label>
      <input id="name" value={name} onChange={(event) => setName(event.target.value)} />
      <p>Вітаємо, {name || 'гостю'}!</p>
    </>
  );
}
```

1. Людина друкує літеру → React викликає `onChange`.
2. `setName` кладе нове значення в стан.
3. Компонент малюється знову, і поле показує `value={name}`.

Значення завжди під рукою — для лічильника символів, підказок, кнопки «Надіслати», що вмикається лише для заповненої форми.

> [!WARNING]
> `value` без `onChange` робить поле **лише для читання**: людина друкує — нічого не змінюється, а React пише в Console: «You provided a `value` prop to a form field without an `onChange` handler». Якщо стан не потрібен — використовуй `defaultValue` (некероване поле).

## Інші поля

| Поле | Значення | Подія |
|---|---|---|
| `<input>`, `<textarea>` | `value={text}` | `onChange={(e) => setText(e.target.value)}` |
| `<select>` | `value={level}` на самому select | `onChange={(e) => setLevel(e.target.value)}` |
| прапорець `<input type="checkbox">` | `checked={agree}` | `onChange={(e) => setAgree(e.target.checked)}` |

У React `<textarea>` отримує `value`, а не текст між тегами, а вибраний пункт задається `value` на `<select>`, а не `selected` на `<option>`. `onChange` у React спрацьовує **на кожен символ** — як подія `input` у браузері.

Порожній перший пункт `<option value="">Оберіть рівень</option>` — звичний спосіб сказати «ще нічого не вибрано».

## Надсилання

```tsx
function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  // перевірити, зберегти, очистити
}

<form noValidate onSubmit={handleSubmit}>…<button type="submit">Записатися</button></form>;
```

- `preventDefault()` — інакше браузер відправить форму й перезавантажить сторінку разом з усім станом.
- `noValidate` вимикає вбудовані підказки браузера — помилки показуємо самі.
- Обробник — на формі (`onSubmit`), а не на кнопці: так Enter у полі теж надсилає.

## Помилки в стані

```tsx
const [errors, setErrors] = useState<Record<string, string>>({});

function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const found: Record<string, string> = {};
  if (name.trim() === '') found.name = 'Вкажи ім\'я';
  if (!level) found.level = 'Обери рівень';
  setErrors(found);
  if (Object.keys(found).length > 0) return;
  saveRegistration({ name: name.trim(), level });
  setName('');
  setLevel('');
}
```

І в розмітці — помилка поруч з полем, пов'язана з ним для екранного читача:

```tsx
<input
  id="name"
  value={name}
  onChange={(event) => setName(event.target.value)}
  aria-invalid={errors.name ? true : undefined}
  aria-describedby={errors.name ? 'name-error' : undefined}
/>
{errors.name && <p id="name-error" className="error">{errors.name}</p>}
```

`undefined` прибирає атрибут зовсім — для правильних полів `aria-invalid` не потрібен.

Очистити форму = покласти в стан порожні значення: поля оновляться самі.

> [!QA]
> Форму перевіряй як і раніше: порожня, межі довжини (19 / 20 символів), пробіли замість тексту, Enter у полі, повторне надсилання. Нове в React — дивитися в Console: попередження про `value` без `onChange` означає «поле не працює».

## Підсумок

- Кероване поле: `value` зі стану + `onChange`, що оновлює стан; для прапорця — `checked`.
- `value` без `onChange` — поле лише для читання (і попередження в Console); без стану — `defaultValue`.
- `onSubmit` на формі, перший рядок — `event.preventDefault()`; `noValidate` для власних повідомлень.
- Помилки — у стані; поле отримує `aria-invalid` і `aria-describedby`.
- Очистити форму — скинути стан.
