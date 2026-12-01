const list = document.querySelector<HTMLUListElement>('#wishlist');
const count = document.querySelector('#wishlist-count');
const empty = document.querySelector<HTMLElement>('#empty');
if (!list || !count || !empty) throw new Error('На сторінці немає #wishlist, #wishlist-count або #empty');

// твій код тут: один обробник click на list
