// Made-up demo data. Prices are placeholders; phone numbers are 555 numbers.
export const SALON = {
  name: 'Bloom Salon',
  phone: '(555) 010-1234',
  tel: '+15550101234',
  address: '123 Blossom Lane, Your City, ST 00000',
  hours: 'Tue–Fri 9–7 · Sat 9–4 · Sun–Mon closed',
};
export const SERVICES = [
  { id: 'cut', name: "Women's Cut & Style", price: 75, mins: 60, cat: 'Cut & Style', desc: 'Consultation, precision cut and a finish styled for your everyday.' },
  { id: 'blowout', name: 'Blowout', price: 55, mins: 45, cat: 'Cut & Style', desc: 'A smooth, lasting blowout for an event or a midweek refresh.' },
  { id: 'braids', name: 'Braids & Updos', price: 95, mins: 75, cat: 'Cut & Style', desc: 'Braids, buns and event updos pinned to last all night.' },
  { id: 'color', name: 'Color', price: 120, mins: 90, cat: 'Color', desc: 'Single-process color for a rich, even tone and healthy shine.' },
  { id: 'balayage', name: 'Highlights / Balayage', price: 180, mins: 150, cat: 'Color', desc: 'Soft dimension or lived-in brightness, painted by hand.' },
  { id: 'treat', name: 'Deep Conditioning Treatment', price: 45, mins: 30, cat: 'Treatments', desc: 'A restorative mask to soften, strengthen and add shine.' },
];
export const STYLISTS = [
  { id: 'maya', name: 'Maya R.', role: 'Lead stylist · cuts & curls' },
  { id: 'elena', name: 'Elena V.', role: 'Colorist · balayage' },
  { id: 'priya', name: 'Priya S.', role: 'Braids, updos & blowouts' },
];
export const priceLabel = (s) => `from $${s.price}`;
export function fillServiceSelect(select) {
  if (!select) return;
  for (const s of SERVICES) {
    const o = document.createElement('option');
    o.value = s.id; o.textContent = `${s.name} — ${priceLabel(s)}`;
    select.appendChild(o);
  }
}
