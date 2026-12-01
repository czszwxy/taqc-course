const form = document.querySelector<HTMLFormElement>('#signup');
const email = document.querySelector<HTMLInputElement>('#email');
const password = document.querySelector<HTMLInputElement>('#password');
const confirm = document.querySelector<HTMLInputElement>('#confirm');
const about = document.querySelector<HTMLTextAreaElement>('#about');
const aboutCount = document.querySelector('#about-count');
const status = document.querySelector('#form-status');
if (!form || !email || !password || !confirm || !about || !aboutCount || !status) throw new Error('На сторінці бракує елементів форми');

const fields = [email, password, confirm];

const updateCount = (): void => {
  aboutCount.textContent = `${about.value.length} / ${about.maxLength}`;
};

const showError = (field: HTMLInputElement): boolean => {
  const valid = field.checkValidity();
  const message = field.validity.valueMissing ? field.dataset.missing : field.dataset.invalid;
  const error = document.getElementById(`${field.id}-error`);
  if (error) {
    error.textContent = valid ? '' : (message ?? '');
    error.hidden = valid;
  }
  if (valid) field.removeAttribute('aria-invalid');
  else field.setAttribute('aria-invalid', 'true');
  return valid;
};

about.addEventListener('input', updateCount);

form.addEventListener('submit', (event) => {
  event.preventDefault();
  confirm.setCustomValidity(confirm.value === password.value ? '' : 'Паролі не збігаються');
  const invalid = fields.filter((field) => !showError(field));
  if (invalid.length > 0) {
    status.textContent = `Виправ помилки у формі (${invalid.length})`;
    invalid[0]?.focus();
    return;
  }
  status.textContent = `Акаунт для ${email.value} створено!`;
  form.reset();
  updateCount();
});
