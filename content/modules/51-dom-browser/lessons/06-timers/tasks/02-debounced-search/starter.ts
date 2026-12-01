const DEBOUNCE_MS = 300;

const search = document.querySelector<HTMLInputElement>('#search');
const status = document.querySelector('#search-status');
const items = Array.from(document.querySelectorAll<HTMLLIElement>('#results li'));
if (!search || !status) throw new Error('Немає #search або #search-status');

// твій код тут: debounce на input і фільтр
