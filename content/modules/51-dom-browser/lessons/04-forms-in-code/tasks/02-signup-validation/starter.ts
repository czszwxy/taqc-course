const form = document.querySelector<HTMLFormElement>('#signup');
const email = document.querySelector<HTMLInputElement>('#email');
const password = document.querySelector<HTMLInputElement>('#password');
const confirm = document.querySelector<HTMLInputElement>('#confirm');
const about = document.querySelector<HTMLTextAreaElement>('#about');
const aboutCount = document.querySelector('#about-count');
const status = document.querySelector('#form-status');
if (!form || !email || !password || !confirm || !about || !aboutCount || !status) throw new Error('На сторінці бракує елементів форми');

// твій код тут: лічильник символів і обробник submit
