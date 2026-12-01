const lines = document.querySelector('#cart-lines');
const title = document.querySelector<HTMLElement>('#cart-title');
const dialog = document.querySelector<HTMLDialogElement>('#confirm-delete');
const dialogText = document.querySelector('#confirm-text');
if (!lines || !title || !dialog || !dialogText) throw new Error('На сторінці бракує елементів кошика чи діалогу');

// твій код тут: відкрити діалог по «Видалити» і вирішити все в обробнику close
