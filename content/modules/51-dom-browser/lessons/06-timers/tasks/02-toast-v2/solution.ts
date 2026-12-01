const SHOW_MS = 3000;

const catalog = document.querySelector('#catalog');
const toast = document.querySelector<HTMLElement>('#toast');
if (!catalog || !toast) throw new Error('Немає #catalog або #toast');

let hideTimer: number | undefined;

catalog.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const name = event.target.closest<HTMLElement>('.add')?.dataset.name;
  if (!name) return;
  toast.textContent = `«${name}» додано в кошик`;
  toast.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    toast.hidden = true;
  }, SHOW_MS);
});
