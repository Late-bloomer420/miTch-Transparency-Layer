'use strict';
const result = document.getElementById('result');
document.getElementById('add-form').addEventListener('click', () => {
  const form = document.createElement('form');
  form.addEventListener('submit', (event) => event.preventDefault());
  const label = document.createElement('label');
  label.textContent = 'Date of birth ';
  const input = document.createElement('input');
  input.name = 'birthdate';
  input.autocomplete = 'bday';
  label.append(input);
  form.append(label);
  document.getElementById('form-container').replaceChildren(form);
  result.textContent = 'Form added';
});
document.getElementById('change-form').addEventListener('click', () => {
  const input = document.querySelector('#form-container input');
  if (!input) { result.textContent = 'Add the form first'; return; }
  input.name = 'email';
  input.autocomplete = 'email';
  result.textContent = 'Metadata changed';
});
document.getElementById('canvas').addEventListener('click', () => {
  const canvas = document.createElement('canvas');
  canvas.getContext('2d').fillRect(0, 0, 1, 1);
  canvas.toDataURL();
  result.textContent = 'Canvas read completed';
});
document.getElementById('csp').addEventListener('click', () => {
  try { (0, eval)('1 + 1'); result.textContent = 'Eval unexpectedly allowed'; }
  catch { result.textContent = 'Eval blocked'; }
});
document.getElementById('failure').addEventListener('click', async () => {
  try { await fetch('http://127.0.0.1:8766/unreachable'); result.textContent = 'Request unexpectedly succeeded'; }
  catch { result.textContent = 'Request failed'; }
});
