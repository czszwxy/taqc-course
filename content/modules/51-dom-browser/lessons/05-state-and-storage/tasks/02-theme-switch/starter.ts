type Theme = 'light' | 'dark';

const KEY = 'gadgetly:theme';
const toggle = document.querySelector<HTMLButtonElement>('#theme-toggle');
if (!toggle) throw new Error('Немає #theme-toggle');

// твій код тут: тема зі сховища на старті, перемикання й збереження по кліку
