// Demo booking form: validates on the page, stores nothing and sends nothing.
export function wireBooking(form, thanks, { onDone } = {}) {
  if (!form) return;
  const err = form.querySelector('[data-error]');
  const today = new Date().toISOString().slice(0, 10);
  const date = form.querySelector('input[name="date"]');
  if (date) date.min = today;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const name = String(f.get('name') || '').trim();
    const phone = String(f.get('phone') || '').trim();
    const msg =
      !name ? 'Please add your name.' :
      !/^[\d\s()+.\-]{7,20}$/.test(phone) ? 'Please add a phone number (any 555 number works for the demo).' :
      !f.get('date') ? 'Please pick a date.' :
      !f.get('time') ? 'Please pick a time.' :
      !f.get('service') ? 'Please choose a service.' : '';
    if (msg) { if (err) { err.hidden = false; err.textContent = msg; } return; }
    if (err) err.hidden = true;
    form.hidden = true;
    thanks.hidden = false;
    thanks.scrollIntoView({ behavior: 'smooth', block: 'center' });
    onDone && onDone();
  });
  const again = thanks.querySelector('[data-again]');
  if (again) again.addEventListener('click', () => { form.reset(); form.hidden = false; thanks.hidden = true; });
}
