import { SERVICES, STYLISTS, fillServiceSelect, priceLabel } from '../shared/data.js';
import { wireBooking } from '../shared/booking.js';
import { webglOK } from '../shared/hair.js';

export const STATIONS = [
  { id: 'cut', icon: '✂️', label: 'Cut', title: 'Cut station', services: ['cut'] },
  { id: 'blow', icon: '💨', label: 'Blowout', title: 'Blowout bar', services: ['blowout'] },
  { id: 'color', icon: '🎨', label: 'Color', title: 'Color bar', services: ['color', 'balayage'] },
  { id: 'updo', icon: '🌸', label: 'Updos', title: 'Braid & updo chair', services: ['braids'] },
  { id: 'wash', icon: '💧', label: 'Wash', title: 'Wash & treatment', services: ['treat'] },
  { id: 'stylist', icon: '👋', label: 'Stylist', title: 'Meet the stylists', services: [] },
];
const svc = (id) => SERVICES.find((s) => s.id === id);
const ICON = { cut: '✂️', blowout: '💨', braids: '🌸', color: '🎨', balayage: '✨', treat: '💧' };

// menu cards
const cards = document.getElementById('svcCards');
for (const s of SERVICES) {
  const d = document.createElement('div');
  d.className = 'card';
  d.innerHTML = `<span class="i">${ICON[s.id]}</span><b>${s.name}</b><span class="p">${priceLabel(s)}</span> <small>· ${s.mins} min · placeholder</small>`;
  cards.appendChild(d);
}
fillServiceSelect(document.getElementById('service'));
const stylistSel = document.getElementById('stylist');
for (const s of STYLISTS) { const o = document.createElement('option'); o.value = s.id; o.textContent = `${s.name} — ${s.role}`; stylistSel.appendChild(o); }
wireBooking(document.getElementById('form'), document.getElementById('thanks'));

// sheet
const sheet = document.getElementById('sheet');
let room = null, current = null, chosenStylist = 'maya', chosenService = null;
export function openStation(id) {
  const st = STATIONS.find((s) => s.id === id);
  if (!st) return;
  current = st;
  document.getElementById('sheetIcon').textContent = st.icon;
  document.getElementById('sheetTitle').textContent = st.title;
  const body = document.getElementById('sheetBody');
  if (st.id === 'stylist') {
    body.innerHTML = `<p class="note" style="margin:0 0 6px">Made-up team for the demo. Pick who you'd like:</p><div class="stylist-pick">${STYLISTS.map((p, i) =>
      `<button type="button" data-id="${p.id}" aria-pressed="${p.id === chosenStylist}"><span class="av">${['💇‍♀️', '🎨', '🌸'][i]}</span><span><b>${p.name}</b><small>${p.role}</small></span></button>`).join('')}</div>`;
    body.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      chosenStylist = b.dataset.id;
      body.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      document.getElementById('sheetBook').textContent = `Book with ${STYLISTS.find((p) => p.id === chosenStylist).name}`;
    }));
    document.getElementById('sheetBook').textContent = `Book with ${STYLISTS.find((p) => p.id === chosenStylist).name}`;
    chosenService = null;
  } else {
    body.innerHTML = st.services.map((sid) => { const s = svc(sid); return `<div class="svc-line"><span><b>${s.name}</b><span class="d">${s.mins} min · ${s.desc}</span></span><span class="p">${priceLabel(s)}<small>placeholder</small></span></div>`; }).join('');
    chosenService = st.services[0];
    document.getElementById('sheetBook').textContent = 'Book this';
  }
  sheet.hidden = false;
  document.getElementById('pins').classList.add('hide');
  room && room.focus(id);
  document.querySelectorAll('.pin').forEach((p) => p.classList.toggle('on', p.dataset.id === id));
}
function closeSheet() {
  sheet.hidden = true; current = null;
  document.getElementById('pins').classList.remove('hide');
  document.querySelectorAll('.pin').forEach((p) => p.classList.remove('on'));
  room && room.focus(null);
}
document.getElementById('sheetBack').addEventListener('click', closeSheet);
document.getElementById('sheetBook').addEventListener('click', () => {
  const form = document.getElementById('form');
  if (chosenService) document.getElementById('service').value = chosenService;
  if (current && current.id === 'stylist') stylistSel.value = chosenStylist;
  if (form.hidden) { form.hidden = false; document.getElementById('thanks').hidden = true; }
  form.classList.add('flash'); setTimeout(() => form.classList.remove('flash'), 1600);
  closeSheet();
  document.getElementById('book').scrollIntoView({ behavior: 'smooth' });
});

// pins (DOM buttons positioned by the 3D view)
const pins = document.getElementById('pins');
for (const st of STATIONS) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'pin'; b.dataset.id = st.id;
  b.innerHTML = `<span class="i">${st.icon}</span>${st.label}`;
  b.addEventListener('click', () => openStation(st.id));
  pins.appendChild(b);
}

function fallback() {
  document.getElementById('c').style.display = 'none';
  pins.hidden = true;
  const fb = document.getElementById('fallback'); fb.hidden = false;
  const list = document.getElementById('fbList');
  for (const st of STATIONS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${st.icon} ${st.label}`; b.addEventListener('click', () => openStation(st.id)); list.appendChild(b); }
}
if (!webglOK()) fallback();
else import('./room.js').then((m) => { room = m.createRoom(document.getElementById('c'), pins, openStation); }).catch((e) => { console.warn('3D unavailable', e); fallback(); });
