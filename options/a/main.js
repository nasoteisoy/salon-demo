import { SERVICES, fillServiceSelect, priceLabel } from '../shared/data.js';
import { wireBooking } from '../shared/booking.js';
import { HAIR_COLORS, STYLES, webglOK } from '../shared/hair.js';

const STYLE_ORDER = ['waves', 'bob', 'curls', 'braids', 'fade', 'updo'];
const STYLE_LABEL = { waves: 'Waves', bob: 'Bob', curls: 'Curls', braids: 'Braid', fade: 'Fade', updo: 'Updo' };
const STYLE_SERVICE = { waves: 'blowout', bob: 'cut', curls: 'cut', braids: 'braids', fade: 'cut', updo: 'braids' };
const state = { style: 'waves', color: 'chestnut' };

// --- services + form ---
const list = document.getElementById('svcList');
for (const s of SERVICES) {
  const li = document.createElement('li');
  li.innerHTML = `<strong>${s.name}</strong><span class="p">${priceLabel(s)}<small>placeholder</small></span><span class="d">${s.mins} min · ${s.desc}</span>`;
  list.appendChild(li);
}
fillServiceSelect(document.getElementById('service'));
wireBooking(document.getElementById('form'), document.getElementById('thanks'));

// --- pickers ---
const lookTag = document.getElementById('lookTag');
const lookText = () => `${STYLE_LABEL[state.style]} · ${HAIR_COLORS[state.color].label}`;
let viewer = null;
const stylesEl = document.getElementById('styles');
for (const k of STYLE_ORDER) {
  const b = document.createElement('button');
  b.className = 'chip'; b.type = 'button'; b.dataset.style = k; b.textContent = STYLE_LABEL[k];
  b.setAttribute('aria-pressed', String(k === state.style));
  b.addEventListener('click', () => pick({ style: k }));
  stylesEl.appendChild(b);
}
const colorsEl = document.getElementById('colors');
for (const [k, c] of Object.entries(HAIR_COLORS)) {
  const b = document.createElement('button');
  b.className = 'sw'; b.type = 'button'; b.dataset.color = k;
  b.style.background = `linear-gradient(160deg, #${c.tip.toString(16).padStart(6, '0')}, #${c.root.toString(16).padStart(6, '0')})`;
  b.setAttribute('aria-label', c.label); b.setAttribute('aria-pressed', String(k === state.color));
  b.innerHTML = `<span>${c.label}</span>`;
  b.addEventListener('click', () => pick({ color: k }));
  colorsEl.appendChild(b);
}
function pick(change) {
  Object.assign(state, change);
  stylesEl.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.style === state.style)));
  colorsEl.querySelectorAll('.sw').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === state.color)));
  lookTag.textContent = lookText();
  viewer && viewer.show(state.style, state.color);
}
document.getElementById('bookLook').addEventListener('click', () => {
  const sel = document.getElementById('service');
  sel.value = state.color === 'chestnut' || state.color === 'espresso' ? STYLE_SERVICE[state.style] : 'color';
  document.getElementById('look').value = lookText();
  const form = document.getElementById('form');
  if (form.hidden) { form.hidden = false; document.getElementById('thanks').hidden = true; }
  form.classList.add('flash');
  setTimeout(() => form.classList.remove('flash'), 1600);
  document.getElementById('book').scrollIntoView({ behavior: 'smooth' });
});
lookTag.textContent = lookText();

// --- 3D ---
function fallback() {
  document.getElementById('fallback').hidden = false;
  document.getElementById('c').style.display = 'none';
  document.getElementById('hint').hidden = true;
}
if (!webglOK()) fallback();
else {
  import('./viewer.js')
    .then((m) => { viewer = m.createViewer(document.getElementById('c'), document.getElementById('hint')); viewer.show(state.style, state.color); })
    .catch((e) => { console.warn('3D unavailable', e); fallback(); });
}
