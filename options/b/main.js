import { SERVICES, fillServiceSelect, priceLabel } from '../shared/data.js';
import { wireBooking } from '../shared/booking.js';
import { webglOK } from '../shared/hair.js';

document.querySelectorAll('.menu').forEach((ul) => {
  for (const s of SERVICES.filter((x) => x.cat === ul.dataset.cat)) {
    const li = document.createElement('li');
    li.innerHTML = `<strong>${s.name}</strong><span class="p">${priceLabel(s)}<small>placeholder</small></span><span class="d">${s.mins} min · ${s.desc}</span>`;
    ul.appendChild(li);
  }
});
fillServiceSelect(document.getElementById('service'));
wireBooking(document.getElementById('form'), document.getElementById('thanks'));

const bar = document.getElementById('bar');
const progress = () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
};
addEventListener('scroll', () => { bar.style.width = `${progress() * 100}%`; }, { passive: true });

const fallback = () => { document.getElementById('fallback').hidden = false; document.getElementById('c').style.display = 'none'; };
if (!webglOK()) fallback();
else import('./sculpture.js').then((m) => m.start(document.getElementById('c'), progress)).catch((e) => { console.warn('3D unavailable', e); fallback(); });
