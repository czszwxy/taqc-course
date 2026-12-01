const greeting = document.getElementById('#greeting');
const counter = document.querySelector('cart-count');
const customer = document.body.dataset.customer;

greeting!.textContent = `Вітаємо, ${customer}!`;
counter!.textContent = String(document.querySelectorAll('.cart-line').length);
