# Події

Сторінка оживає, коли реагує на людину: клік, натиснута клавіша, введений символ, надіслана форма. Кожна така дія — **подія** (event), і скрипт може на неї підписатися.

## addEventListener

Фотогалерея, кнопка «Подобається»:

```ts
const like = document.querySelector<HTMLButtonElement>('#like');
if (!like) throw new Error('Немає #like');

let likes = 0;
like.addEventListener('click', () => {
  likes += 1;
  like.textContent = `♥ ${likes}`;
  like.setAttribute('aria-pressed', 'true');
});
```

Функція-обробник (handler) виконується щоразу, коли подія стається. Один елемент може мати багато обробників, а `addEventListener` не стирає попередні (на відміну від `like.onclick = …`).

## Об'єкт події

Обробник отримує об'єкт з подробицями. TypeScript знає його тип за назвою події:

| Подія | Тип | Корисне |
|---|---|---|
| `click` | `MouseEvent` | `target`, `clientX` |
| `keydown` | `KeyboardEvent` | `key` (`'Enter'`, `'Escape'`, `'ArrowRight'`) |
| `input` | `Event` / `InputEvent` | `target` — поле, у якого щойно змінилося `value` |
| `submit` | `SubmitEvent` | `preventDefault()` |

```ts
document.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowRight') showNextPhoto();
  if (event.key === 'Escape') closeViewer();
});
```

`event.target` — елемент, **на якому** подія сталася (наприклад, іконка всередині кнопки), `event.currentTarget` — елемент, **чий** обробник зараз працює. У TypeScript `target` має тип `EventTarget | null`, тож перед використанням його звужують:

```ts
gallery.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const photo = event.target.closest<HTMLElement>('.photo');
  if (photo) openViewer(photo.dataset.id);
});
```

## preventDefault

Деякі події мають дію браузера за замовчуванням: посилання переходить на іншу сторінку, форма надсилається й перезавантажує сторінку. `event.preventDefault()` її скасовує — так форму обробляє скрипт (урок 4).

## Спливання і делегування

Подія не залишається на елементі: після нього вона **спливає** (bubbling) вгору — до батька, його батька… аж до `document`. Перед цим вона «занурюється» від `document` до елемента (capturing), але обробники за замовчуванням слухають саме спливання.

Завдяки спливанню можна повісити **один** обробник на батька замість сотні на кожну кнопку — це **делегування**:

```ts
const album = document.querySelector('#album');
album?.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const remove = event.target.closest('.remove-photo');
  if (!remove) return;                         // клікнули не по кнопці
  remove.closest('.photo')?.remove();
});
```

Делегування працює і для елементів, яких ще не було, коли скрипт запускався: нові фото, додані пізніше, теж мають кнопку, і клік по ній спливе до `#album`.

## Ще кілька правил

- `{ once: true }` — обробник спрацює один раз і сам зніметься. `removeEventListener(type, handler)` знімає вручну (потрібна та сама функція, не нова стрілка).
- `<button>` у формі за замовчуванням — **submit**. Кнопка «Назад», «+» чи «Показати пароль» у формі має `type="button"`, інакше вона надішле форму.
- Вимкнена кнопка (`disabled`) не отримує `click` взагалі.
- `stopPropagation()` зупиняє спливання — але це ламає делегування в іншому коді, тож потрібен він рідко.

> [!QA]
> «Кнопка спрацьовує двічі» часто означає, що обробник додали двічі (наприклад, при кожному рендері). «Кнопки нових товарів не працюють» — обробники повісили на кожну кнопку при завантаженні, а нові з'явилися пізніше. Обидва баги лікує делегування.

## Підсумок

- `addEventListener(type, handler)`; обробник отримує типізований об'єкт події.
- `target` — де сталася подія, `currentTarget` — чий обробник; звужуй `target` через `instanceof Element`.
- `preventDefault()` скасовує дію браузера.
- Події спливають: один обробник на батькові + `closest()` = делегування, що працює і для нових елементів.
- Кнопки у формі, що не надсилають її, — `type="button"`.
