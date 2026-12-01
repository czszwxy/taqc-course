const list = document.querySelector<HTMLUListElement>('#wishlist');
const count = document.querySelector('#wishlist-count');
const empty = document.querySelector<HTMLElement>('#empty');
if (!list || !count || !empty) throw new Error('На сторінці немає #wishlist, #wishlist-count або #empty');

list.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('.remove');
  if (!button) return;
  button.closest('li')?.remove();
  const left = list.querySelectorAll('li').length;
  count.textContent = String(left);
  empty.hidden = left > 0;
});
