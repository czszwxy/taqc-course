const DEBOUNCE_MS = 300;

const search = document.querySelector<HTMLInputElement>('#search');
const status = document.querySelector('#search-status');
const items = Array.from(document.querySelectorAll<HTMLLIElement>('#results li'));
if (!search || !status) throw new Error('Немає #search або #search-status');

const applyFilter = (): void => {
  const query = search.value.trim().toLowerCase();
  items.forEach((item) => {
    item.hidden = !(item.dataset.name ?? '').toLowerCase().includes(query);
  });
  const shown = items.filter((item) => !item.hidden).length;
  status.textContent = shown === 0 ? 'Нічого не знайдено' : `Знайдено: ${shown}`;
};

let timer: number | undefined;
search.addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(applyFilter, DEBOUNCE_MS);
});
