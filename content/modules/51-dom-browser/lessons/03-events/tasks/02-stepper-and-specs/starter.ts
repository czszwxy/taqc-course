const PRICE = 2499;
const MIN = 1;
const MAX = 10;

const minus = document.querySelector<HTMLButtonElement>('#minus');
const plus = document.querySelector<HTMLButtonElement>('#plus');
const qtyOutput = document.querySelector('#qty');
const totalOutput = document.querySelector('#line-total');
const toggle = document.querySelector<HTMLButtonElement>('#specs-toggle');
const specs = document.querySelector<HTMLElement>('#specs');
if (!minus || !plus || !qtyOutput || !totalOutput || !toggle || !specs) throw new Error('На сторінці бракує елементів');

// твій код тут
