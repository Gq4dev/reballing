// Confirms destructive actions and shows how many files were picked.
document.addEventListener('submit', (event) => {
  const message = event.target.dataset.confirm;
  if (message && !window.confirm(message)) event.preventDefault();
});

for (const input of document.querySelectorAll('[data-file-input]')) {
  const label = input.closest('form').querySelector('[data-file-label]');
  input.addEventListener('change', () => {
    const n = input.files.length;
    if (label && n > 0) label.textContent = n === 1 ? input.files[0].name : `${n} fotos seleccionadas`;
  });
}
