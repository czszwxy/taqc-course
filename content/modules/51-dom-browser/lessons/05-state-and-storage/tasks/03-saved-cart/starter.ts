interface CartLine {
  id: string;
  qty: number;
}

const KEY = 'gadgetly:cart';
const catalog = document.querySelector('#catalog');
const countOutput = document.querySelector('#cart-count');
const totalOutput = document.querySelector('#cart-total');
const clearButton = document.querySelector('#clear-cart');
if (!catalog || !countOutput || !totalOutput || !clearButton) throw new Error('На сторінці бракує елементів кошика');

let cart: CartLine[] = [];

// твій код тут: load(), save(), render(), «Додати» і «Очистити кошик»
