const lines = document.querySelector('#cart-lines');
const title = document.querySelector<HTMLElement>('#cart-title');
const dialog = document.querySelector<HTMLDialogElement>('#confirm-delete');
const dialogText = document.querySelector('#confirm-text');
if (!lines || !title || !dialog || !dialogText) throw new Error('На сторінці бракує елементів кошика чи діалогу');

let pending: HTMLLIElement | null = null;

lines.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('.delete');
  if (!button) return;
  pending = button.closest('li');
  const name = pending?.querySelector('.name')?.textContent ?? '';
  dialogText.textContent = `«${name}» зникне з кошика.`;
  dialog.returnValue = '';
  dialog.showModal();
});

dialog.addEventListener('close', () => {
  if (!pending) return;
  if (dialog.returnValue === 'confirm') {
    pending.remove();
    title.focus();
  } else {
    pending.querySelector<HTMLButtonElement>('.delete')?.focus();
  }
  pending = null;
});
