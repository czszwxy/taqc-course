# Доступні діалоги й вкладки

Діалог підтвердження й вкладки — два віджети, які є майже на кожному сайті й які найчастіше роблять недоступними: діалог, з якого не вийти клавіатурою, вкладки, що працюють лише мишкою. Браузер і стандарт ARIA дають готові рецепти — треба лише не зламати їх.

## Діалог: <dialog> і showModal

Фотогалерея, видалення альбому:

```html
<dialog id="delete-album" aria-labelledby="delete-title">
  <form method="dialog">
    <h2 id="delete-title">Видалити альбом?</h2>
    <p id="delete-text"></p>
    <button value="cancel">Скасувати</button>
    <button value="delete">Видалити</button>
  </form>
</dialog>
```

```ts
openButton.addEventListener('click', () => {
  dialog.returnValue = '';
  dialogText.textContent = `Альбом «${album.name}» зникне назавжди.`;
  dialog.showModal();
});

dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'delete') removeAlbum();
});
```

Що дає `showModal()` без жодного коду:

- решта сторінки стає недоступною (`inert`) — ні мишкою, ні Tab за діалог не вийти;
- фокус переходить усередину діалогу (на перший елемент, що може мати фокус, або на той, що має `autofocus`);
- **Escape** закриває діалог;
- після закриття фокус повертається туди, звідки діалог відкрили.

`<form method="dialog">` закриває діалог кнопкою, а `value` натиснутої кнопки стає `dialog.returnValue`. Подія `close` — єдине місце, де вирішують, що робити далі.

Куди ставити фокус після дії: якщо кнопка, що відкрила діалог, лишилася — природно повернутися до неї (браузер так і робить). Якщо її видалили разом з альбомом — фокус треба перенести самому, на щось поруч чи на заголовок списку (з `tabindex="-1"`, щоб йому можна було дати фокус з коду).

## Вкладки: патерн ARIA

```html
<div role="tablist" aria-label="Про книжку">
  <button role="tab" id="tab-summary" aria-selected="true" aria-controls="panel-summary" tabindex="0">Анотація</button>
  <button role="tab" id="tab-author" aria-selected="false" aria-controls="panel-author" tabindex="-1">Автор</button>
</div>
<div role="tabpanel" id="panel-summary" aria-labelledby="tab-summary">…</div>
<div role="tabpanel" id="panel-author" aria-labelledby="tab-author" hidden>…</div>
```

Правила з APG (ARIA Authoring Practices Guide):

| Що | Як |
|---|---|
| вибрана вкладка | `aria-selected="true"`, решта — `"false"` |
| видима панель | лише панель вибраної вкладки, решта — `hidden` |
| Tab | потрапляє лише на **вибрану** вкладку (`tabindex="0"`, решта `-1`) і далі — у панель |
| ← / → | попередня / наступна вкладка, з кінця — на початок |
| Home / End | перша / остання вкладка |

Прийом з `tabindex` називається **roving tabindex**: «нуль» переїжджає разом із вибором, тож Tab не проходить через усі вкладки по черзі, а стрілки — проходять.

```ts
function selectTab(tab: HTMLElement): void {
  tabs.forEach((t) => {
    const selected = t === tab;
    t.setAttribute('aria-selected', String(selected));
    t.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(t.getAttribute('aria-controls') ?? '');
    if (panel) panel.hidden = !selected;
  });
  tab.focus();
}
```

Стрілки слухають на `tablist` (подія `keydown` спливає), індекс сусіда рахують з остачею: `(index + 1) % tabs.length`.

> [!WARNING]
> Не роби вкладки посиланнями на якорі й не став `role="tab"` на `<div>` без `tabindex`: перше змішує навігацію з перемиканням, друге робить вкладку недосяжною з клавіатури.

> [!QA]
> Перевірка віджета без мишки: Tab до віджета, стрілки, Home / End, Enter / Space, Escape у діалозі. І з екранним читачем: чи чути «вкладка, 2 з 3, вибрана», чи оголошується назва діалогу. Playwright-локатор `getByRole('tab', { name: 'Автор', selected: true })` перевіряє саме ARIA-стан.

## Підсумок

- `<dialog>` + `showModal()`: інертний фон, фокус усередині, Escape, повернення фокусу — безкоштовно.
- `<form method="dialog">` + `value` кнопок → `returnValue`; рішення — в обробнику `close`.
- Видалив(ла) те, що мало фокус, — перенеси фокус сам(а).
- Вкладки: `role="tablist" / "tab" / "tabpanel"`, `aria-selected`, `aria-controls`, roving tabindex, стрілки + Home / End.
