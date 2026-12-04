import * as THREE from 'three';
import { HAIR_COLORS } from '../shared/hair.js';
import { createHairSegmenter, createRealHairLayer } from './realhair.js';
import { SERVICES, fillServiceSelect, priceLabel } from '../shared/data.js';
import { wireBooking } from '../shared/booking.js';
import { createBouffantCap, createThermalCap, createStylingCape, createFaceOccluder } from './wearables.js';
import { createTracker } from './tracker.js';

const STYLE_ORDER = ['own'];
const STYLE_LABEL = { own: 'My hair' };
const LENGTHS = [
  { id: 'pixie', label: 'Pixie', trim: 0.2, ext: 0 },
  { id: 'chin', label: 'Chin', trim: 0.5, ext: 0 },
  { id: 'shoulder', label: 'Shoulder', trim: 1, ext: 0 },
  { id: 'midback', label: 'Mid-back', trim: 1, ext: 1 },
];
const WEAR = [
  { id: 'none', label: 'None', icon: '🚫' },
  { id: 'bouffant', label: 'Bouffant cap', icon: '🧢' },
  { id: 'thermal', label: 'Thermal cap', icon: '♨️' },
  { id: 'cape', label: 'Styling cape', icon: '🧥' },
];
const PRODUCTS = [
  { name: 'Silk Repair Mask', note: 'Deep conditioning', price: 28 },
  { name: 'Gloss Shine Spray', note: 'Finish', price: 19 },
  { name: 'Heat Shield Cream', note: 'Before blowouts', price: 22 },
  { name: 'Scalp Oil Drops', note: 'Night care', price: 24 },
];
const CM_PER_HEAD_UNIT = 15.0 / 1.8; // MediaPipe's metric space is in cm; our skull is 1.8 units wide

const state = {
  style: 'own', colorA: null, colorB: null, mix: 0.5, mixMode: 0, length: 'shoulder', wear: 'none', gloss: false,
  compare: false, split: 0.5, tab: 'styles', mirror: true,
};

const $ = (s) => document.querySelector(s);
const video = $('#video'), photo = $('#photo'), canvas = $('#gl'), stage = $('#stage');
const statusEl = $('#status');
const setStatus = (t, fade = false) => { statusEl.textContent = t; statusEl.hidden = !t; statusEl.classList.toggle('gone', false); if (fade) setTimeout(() => statusEl.classList.add('gone'), 2500); };
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2600); }

// ---------------- look hash (share link) ----------------
function encodeLook() {
  const p = new URLSearchParams();
  p.set('style', state.style); if (state.colorA) p.set('c1', state.colorA);
  if (state.colorB) { p.set('c2', state.colorB); p.set('mix', String(Math.round(state.mix * 100))); p.set('mode', state.mixMode ? 'ombre' : 'blend'); }
  p.set('len', state.length);
  if (state.wear !== 'none') p.set('wear', state.wear);
  return p.toString();
}
function decodeLook() {
  const h = location.hash.replace(/^#/, '');
  const q = h.includes('&') ? h.slice(h.indexOf('&') + 1) : '';
  const p = new URLSearchParams(q);
  if (STYLE_ORDER.includes(p.get('style'))) state.style = p.get('style');
  if (HAIR_COLORS[p.get('c1')]) state.colorA = p.get('c1');
  if (HAIR_COLORS[p.get('c2')]) state.colorB = p.get('c2');
  if (p.get('mix')) state.mix = Math.min(1, Math.max(0, Number(p.get('mix')) / 100 || 0.5));
  state.mixMode = p.get('mode') === 'ombre' ? 1 : 0;
  if (LENGTHS.some((l) => l.id === p.get('len'))) state.length = p.get('len');
  if (WEAR.some((w) => w.id === p.get('wear'))) state.wear = p.get('wear');
  return h.startsWith('book');
}
const wantsBook = decodeLook();
const bookingLink = () => `${location.origin}${location.pathname}#book&${encodeLook()}`;
function lookSummary() {
  const gloss = state.gloss ? ' · Gloss' : '';
  if (!state.colorA && !state.colorB) return `${STYLE_LABEL[state.style]}${gloss}`;
  const col = state.colorB
    ? `${HAIR_COLORS[state.colorA].label} + ${HAIR_COLORS[state.colorB].label} (${state.mixMode ? 'ombré' : `${Math.round((1 - state.mix) * 100)}/${Math.round(state.mix * 100)}`})`
    : HAIR_COLORS[state.colorA].label;
  const wear = state.wear !== 'none' ? ` · ${WEAR.find((w) => w.id === state.wear).label}` : '';
  return `${STYLE_LABEL[state.style]}${col ? ' · ' + col : ''}${gloss}${wear}`;
}

// ---------------- three.js ----------------
let renderer, scene, camera, anchor, cranRoot, caps = {}, cape = null, occluder;
// ---------------- real-hair layer (segmented recolor of the visitor's own hair) ----------------
let realHair = null, srcTex = null, srcIsVideo = false;
const perf = { frames: 0, t0: performance.now(), fps: 0, trackMs: 0, segMs: 0 };
function initGL() {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(63, 1, 1, 1000);
  camera.position.set(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0x6a5a50, 1.3));
  const key = new THREE.DirectionalLight(0xfff1e2, 2.2); key.position.set(20, 40, 60); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd2b8, 1.2); rim.position.set(-30, 10, -40); scene.add(rim);
  anchor = new THREE.Group();
  anchor.matrixAutoUpdate = false;
  anchor.visible = false;
  scene.add(anchor);
  occluder = createFaceOccluder();
  anchor.add(occluder);
  // MediaPipe's canonical face stops at the forehead; our hair skull includes the cranial vault.
  // Lift (and slightly enlarge) hair + caps so their crown reaches the visitor's crown. The face
  // occluder and the cape stay in canonical space (they line up with the face / chin).
  cranRoot = new THREE.Group();
  cranRoot.position.copy(CRANIUM_OFFSET);
  cranRoot.scale.setScalar(CRANIUM_SCALE);
  anchor.add(cranRoot);
  realHair = createRealHairLayer();
  scene.add(realHair.mesh);
}
function webglOK() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
}
function hex(n) { return '#' + n.toString(16).padStart(6, '0'); }
function applyLook() {
  if (realHair) {
    const u = realHair.uniforms;
    const A = state.colorA ? HAIR_COLORS[state.colorA] : null;
    const B = state.colorB ? HAIR_COLORS[state.colorB] : null;
    if (A) {
      u.uColA.value.set(hex(A.tip));
      u.uColB.value.set(hex((B || A).tip));
      u.uMix.value = B ? (state.mixMode ? 1 : state.mix) : 0;
      u.uMode.value = state.mixMode;
      u.uStrength.value = 0.92;
    } else {
      u.uStrength.value = 0;
    }
    u.uGloss.value = state.gloss ? 1 : 0;
  }
  // wearables
  const capOn = state.wear === 'bouffant' || state.wear === 'thermal';
  if (state.wear === 'bouffant' && !caps.bouffant) { caps.bouffant = createBouffantCap(); cranRoot.add(caps.bouffant); }
  if (state.wear === 'thermal' && !caps.thermal) { caps.thermal = createThermalCap(); cranRoot.add(caps.thermal); }
  if (caps.bouffant) caps.bouffant.visible = state.wear === 'bouffant';
  if (caps.thermal) caps.thermal.visible = state.wear === 'thermal';
  if (state.wear === 'cape' && !cape) { cape = createStylingCape(); anchor.add(cape); }
  if (cape) cape.visible = state.wear === 'cape';
  updateBookLook();
}
function updateBookLook() { const el = $('#bookLook'); if (el) el.textContent = `Your look: ${lookSummary()}`; }


// ---------------- hair segmentation (runs a few times a second, not every frame) ----------------
let segImage = null, segVideo = null, segBusy = false, lastSegAt = 0, segFails = 0;
const SEG_INTERVAL_MS = 90;
function setSourceTexture() {
  if (!realHair || !source) return;
  if (srcTex) { srcTex.dispose(); srcTex = null; }
  if (source === video) { srcTex = new THREE.VideoTexture(video); srcIsVideo = true; }
  else { srcTex = new THREE.Texture(photo); srcIsVideo = false; }
  srcTex.colorSpace = THREE.NoColorSpace;
  srcTex.minFilter = THREE.LinearFilter; srcTex.magFilter = THREE.LinearFilter;
  srcTex.generateMipmaps = false;
  srcTex.needsUpdate = true;
  realHair.setSource(srcTex);
  updateCrop();
}
function updateCrop() {
  if (!realHair || !sourceW) return;
  const cw = stage.clientWidth, ch = stage.clientHeight;
  if (!cw || !ch) return;
  const s = Math.max(cw / sourceW, ch / sourceH);
  const kx = (sourceW * s) / cw, ky = (sourceH * s) / ch;
  realHair.uniforms.uCrop.value.set((1 - 1 / kx) / 2, (1 - 1 / ky) / 2, 1 / kx, 1 / ky);
}
async function ensureSegmenter() {
  try {
    if (demo || source === photo) { if (!segImage) segImage = await createHairSegmenter('./vendor/mediapipe/', 'IMAGE'); return segImage; }
    if (!segVideo) segVideo = await createHairSegmenter('./vendor/mediapipe/', 'VIDEO');
    return segVideo;
  } catch (e) { console.warn('hair segmenter failed', e); segFails++; return null; }
}
async function runSegmentation(snap = false) {
  if (!realHair || !source || segBusy || segFails > 2) return;
  segBusy = true;
  try {
    const seg = await ensureSegmenter();
    if (!seg) return;
    const t0 = performance.now();
    let m = null;
    if (source === video) { if (video.readyState >= 2) m = seg.video(video, performance.now()); }
    else m = seg.image(photo);
    perf.segMs = perf.segMs * 0.8 + (performance.now() - t0) * 0.2;
    if (m) { realHair.updateMask(m, snap); m.close && m.close(); }
  } catch (e) { console.warn('segmentation error', e); segFails++; }
  finally { segBusy = false; }
}

// ---------------- source: camera or demo photo ----------------
let source = null, sourceW = 0, sourceH = 0, tracker = null, imageTracker = null, videoTracker = null, lastResult = null, demo = false;
async function startCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false });
  video.srcObject = stream;
  await video.play();
  source = video;
  if (!videoTracker) videoTracker = await createTracker('./vendor/mediapipe/', 'VIDEO');
  tracker = videoTracker;
  demo = false; document.body.classList.remove('demo'); // only now may the loop call detectForVideo
  sourceW = video.videoWidth; sourceH = video.videoHeight;
  setSourceTexture();
  if (realHair) realHair.clearMask();
}
async function startDemo() {
  await photo.decode();
  source = photo; demo = true; document.body.classList.add('demo');
  sourceW = photo.naturalWidth; sourceH = photo.naturalHeight;
  setSourceTexture();
  if (realHair) realHair.clearMask();
  runSegmentation(true);
  const r = tracker.detectImage(photo);
  lastResult = r;
  if (r) applyPose(r, true);
}

// ---------------- pose -> anchor ----------------
const poseM = new THREE.Matrix4(), smoothM = new THREE.Matrix4(), tmpM = new THREE.Matrix4();
const S = new THREE.Matrix4().makeScale(CM_PER_HEAD_UNIT, CM_PER_HEAD_UNIT, CM_PER_HEAD_UNIT); // head units -> cm
// our head model vs MediaPipe canonical face: shift so skull centres line up (tuned on the demo photo)
const OFFSET = new THREE.Vector3(0, 0, 0);
const CRANIUM_OFFSET = new THREE.Vector3(0, 0.62, -0.12); // head units, tuned on the demo photo
const CRANIUM_SCALE = 1.06;
let havePose = false, lastSeen = 0;
function applyPose(res, snap = false) {
  poseM.fromArray(res.m);
  poseM.multiply(S);
  poseM.multiply(tmpM.makeTranslation(OFFSET.x, OFFSET.y, OFFSET.z));
  if (!havePose || snap) { anchor.matrix.copy(poseM); havePose = true; }
  else {
    // smooth: decompose-free lerp of matrix elements
    const a = anchor.matrix.elements, b = poseM.elements;
    for (let i = 0; i < 16; i++) a[i] += (b[i] - a[i]) * 0.45;
  }
  anchor.matrixWorldNeedsUpdate = true;
  anchor.visible = true;
  lastSeen = performance.now();
}

// ---------------- layout: map metric camera space to the displayed (object-fit: cover) frame ----------------
function layout() {
  const cw = stage.clientWidth, ch = stage.clientHeight;
  if (!cw || !ch || !sourceW || !renderer) return;
  renderer.setSize(cw, ch, false);
  // object-fit: cover — the displayed frame may be cropped on one axis.
  const s = Math.max(cw / sourceW, ch / sourceH);
  const kx = (sourceW * s) / cw, ky = (sourceH * s) / ch;
  // Perspective camera at the origin looking down -Z with the source frame's vertical FOV (63°).
  // A symmetric view-offset expands the frustum to include the cropped-away part of the frame.
  camera.fov = 63;
  camera.aspect = sourceW / sourceH;
  camera.setViewOffset(sourceW, sourceH, (sourceW - sourceW / kx) / 2, (sourceH - sourceH / ky) / 2, sourceW / kx, sourceH / ky);
  camera.updateProjectionMatrix();
  const m = state.mirror ? 'scaleX(-1)' : 'none';
  canvas.style.transform = m; video.style.transform = m; photo.style.transform = m;
  updateCrop();
}
new ResizeObserver(layout).observe(stage);

// ---------------- compare divider ----------------
const compareEl = $('#compare'), handle = $('#cmpHandle');
function setSplit(x) {
  state.split = Math.min(0.98, Math.max(0.02, x));
  const px = state.split * stage.clientWidth;
  handle.style.left = `${px}px`;
  handle.setAttribute('aria-valuenow', String(Math.round(state.split * 100)));
  // CSS applies clip-path before the mirror transform, so flip the inset when mirrored
  const clip = !state.compare ? 'none' : state.mirror ? `inset(0 ${stage.clientWidth - px}px 0 0)` : `inset(0 0 0 ${px}px)`;
  canvas.style.clipPath = clip;
}
function setCompare(on) {
  state.compare = on;
  compareEl.hidden = !on;
  $('#cmpBtn').setAttribute('aria-pressed', String(on));
  setSplit(state.split);
}
$('#cmpBtn').addEventListener('click', () => setCompare(!state.compare));
let drag = false;
handle.addEventListener('pointerdown', (e) => { drag = true; handle.setPointerCapture(e.pointerId); });
handle.addEventListener('pointermove', (e) => { if (!drag) return; const r = stage.getBoundingClientRect(); setSplit((e.clientX - r.left) / r.width); });
handle.addEventListener('pointerup', () => { drag = false; });
handle.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') setSplit(state.split - 0.05); if (e.key === 'ArrowRight') setSplit(state.split + 0.05); });

// ---------------- bottom bar panels ----------------
const panel = $('#panel');
const swatchBg = (c) => `linear-gradient(160deg, #${c.tip.toString(16).padStart(6, '0')}, #${c.root.toString(16).padStart(6, '0')})`;
function renderPanel() {
  document.querySelectorAll('.bar button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.tab === state.tab)));
  if (state.tab === 'styles') {
    panel.innerHTML = `<div class="title"><span>Your hair</span><b id="lookNow"></b></div>
      <div class="own-card">
        <b>💇‍♀️ Your own hair, as it is</b>
        <p>The mirror shows your real hair. Open <b>Color</b> to see salon shades on it: the color is blended into your own strands, so the texture and shine stay yours.</p>
      </div>`;
  } else if (state.tab === 'color') {
    const keys = Object.keys(HAIR_COLORS);
    panel.innerHTML = `<div class="title"><span>Color · your own hair · tap two shades to mix</span><b id="lookNow"></b></div>
      <div class="swatches"><button type="button" class="sw natural ${state.colorA ? '' : 'sel'}" data-natural aria-label="My natural color"><span>My<br>color</span></button>${keys.map((k) => {
        const n = k === state.colorA ? 1 : k === state.colorB ? 2 : '';
        return `<button type="button" class="sw ${n ? 'sel' : ''}" data-color="${k}" style="background:${swatchBg(HAIR_COLORS[k])}" aria-label="${HAIR_COLORS[k].label}">${n ? `<span class="n">${n}</span>` : ''}</button>`;
      }).join('')}</div>
      <div class="seg" id="modeSeg"><button type="button" data-mode="0" aria-pressed="${state.mixMode === 0}" ${state.colorB ? '' : 'disabled'}>Blend</button><button type="button" data-mode="1" aria-pressed="${state.mixMode === 1}" ${state.colorB ? '' : 'disabled'}>Ombré root→tip</button><button type="button" data-gloss aria-pressed="${state.gloss}">✨ Gloss</button></div>
      <label class="slider"><span>${state.mixMode ? 'Ombré start' : 'Mix'}</span><input type="range" id="mixSlider" min="0" max="100" value="${Math.round(state.mix * 100)}" ${state.colorB ? '' : 'disabled'}></label>`;
    panel.querySelector('[data-natural]').addEventListener('click', () => { state.colorA = null; state.colorB = null; applyLook(); renderPanel(); });
    panel.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.color;
      if (!state.colorA) state.colorA = k;
      else if (!state.colorB && k !== state.colorA) state.colorB = k;
      else if (k === state.colorB) { state.colorB = null; }
      else if (k === state.colorA && state.colorB) { state.colorA = state.colorB; state.colorB = null; }
      else if (k === state.colorA) { state.colorA = null; }
      else state.colorA = k;
      applyLook(); renderPanel();
    }));
    panel.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { state.mixMode = Number(b.dataset.mode); applyLook(); renderPanel(); }));
    panel.querySelector('[data-gloss]').addEventListener('click', () => { state.gloss = !state.gloss; applyLook(); renderPanel(); });
    $('#mixSlider').addEventListener('input', (e) => { state.mix = Number(e.target.value) / 100; applyLook(); });
  } else if (state.tab === 'care') {
    panel.innerHTML = `<div class="title"><span>Spa · caps &amp; cape</span><b id="lookNow"></b></div>
      <div class="hscroll">${WEAR.map((w) => `<button type="button" class="chip" data-wear="${w.id}" aria-pressed="${w.id === state.wear}">${w.icon} ${w.label}</button>`).join('')}</div>
      <p class="hint">Caps sit over the hair and tuck it in. The cape fastens under the chin.</p>`;
    panel.querySelectorAll('[data-wear]').forEach((b) => b.addEventListener('click', () => { state.wear = b.dataset.wear; applyLook(); renderPanel(); }));
  } else if (state.tab === 'shop') {
    panel.innerHTML = `<div class="title"><span>Shop · made-up products</span></div>
      <div class="shop">${PRODUCTS.map((p) => `<div class="prod"><b>${p.name}</b><small>${p.note}</small><span class="p">$${p.price} · demo</span></div>`).join('')}</div>`;
  } else {
    panel.innerHTML = `<div class="title"><span>More</span><b id="lookNow"></b></div>
      <div class="more-grid">
        <button type="button" id="mShare">⤴ Save &amp; share look</button>
        <button type="button" id="mCompare">⇆ Before / after</button>
        <button type="button" id="mMirror">🪞 Mirror: ${state.mirror ? 'on' : 'off'}</button>
        <a href="#book" id="mBook">📅 Book this look</a>
      </div>`;
    $('#mShare').addEventListener('click', shareLook);
    $('#mCompare').addEventListener('click', () => setCompare(!state.compare));
    $('#mMirror').addEventListener('click', () => { state.mirror = !state.mirror; layout(); setSplit(state.split); renderPanel(); });
  }
  const ln = $('#lookNow'); if (ln) ln.textContent = lookSummary();
}
document.querySelectorAll('.bar button').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.tab; renderPanel(); }));
$('#shareBtn').addEventListener('click', shareLook);

// ---------------- save & share ----------------
function fitText(ctx, text, x, y, maxW, size, weight) {
  while (size > 9) {
    ctx.font = `${weight} ${size}px "DM Sans", sans-serif`;
    if (ctx.measureText(text).width <= maxW) break;
    size -= 0.5;
  }
  ctx.fillText(text, x, y, maxW);
}

function composite() {
  const w = stage.clientWidth, h = stage.clientHeight;
  const out = document.createElement('canvas');
  const pr = Math.min(devicePixelRatio, 2);
  out.width = Math.round(w * pr); out.height = Math.round(h * pr);
  const ctx = out.getContext('2d');
  ctx.scale(pr, pr);
  const src = source || photo;
  const sw = sourceW || src.naturalWidth, sh = sourceH || src.naturalHeight;
  const s = Math.max(w / sw, h / sh), dw = sw * s, dh = sh * s;
  const dx = (w - dw) / 2, dy = (h - dh) / 2;
  ctx.save();
  if (state.mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); ctx.drawImage(src, w - dx - dw, dy, dw, dh); }
  else ctx.drawImage(src, dx, dy, dw, dh);
  ctx.restore();
  // full look (the GL canvas is mirrored in CSS; replicate that transform)
  ctx.save();
  if (state.mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(canvas, 0, 0, w, h);
  ctx.restore();
  // caption strip
  ctx.fillStyle = 'rgba(20,16,18,.62)'; ctx.fillRect(0, h - 54, w, 54);
  ctx.fillStyle = '#f6efe8'; ctx.font = '600 15px "DM Sans", sans-serif';
  fitText(ctx, 'Bloom Salon · ' + lookSummary(), 14, h - 30, w - 28, 15, 600);
  ctx.fillStyle = 'rgba(246,239,232,.7)'; ctx.font = '12px "DM Sans", sans-serif';
  ctx.fillText('Demo try-on · nasoteisoy.github.io/salon-demo/options/d/', 14, h - 12);
  return out;
}
async function shareLook() {
  let blob;
  try { blob = await new Promise((res) => composite().toBlob(res, 'image/png')); } catch (e) { blob = null; }
  const link = bookingLink();
  const text = `My Bloom Salon look: ${lookSummary()}. Book it: ${link}`;
  const file = blob ? new File([blob], 'bloom-look.png', { type: 'image/png' }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text, title: 'My Bloom Salon look' }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  } else if (navigator.share) {
    try { await navigator.share({ text, url: link, title: 'My Bloom Salon look' }); } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  if (blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'bloom-look.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  let copied = false;
  try { await navigator.clipboard.writeText(link); copied = true; } catch (e) { /* ignore */ }
  toast(copied ? 'Saved the image and copied the booking link' : 'Saved the image. Booking link is in More.');
  if (!copied) { const sms = document.createElement('a'); sms.href = `sms:?&body=${encodeURIComponent(text)}`; sms.click(); }
}

// ---------------- booking ----------------
fillServiceSelect($('#service'));
wireBooking($('#form'), $('#thanks'));

// ---------------- start ----------------
let glOK = webglOK();
try { if (glOK) initGL(); } catch (e) { glOK = false; console.warn('WebGL failed', e); }
if (!glOK) {
  canvas.hidden = true;
  setStatus('Hair color preview is not available in this browser. You can still see the demo photo and book.');
  document.querySelectorAll('#cmpBtn, #shareBtn').forEach((b) => (b.disabled = true));
} else applyLook();
renderPanel();
setSplit(0.5);

(async () => {
  try { tracker = await createTracker('./vendor/mediapipe/', 'IMAGE'); imageTracker = tracker; }
  catch (e) { console.warn('tracker failed', e); setStatus('Face tracking could not load. Showing the demo photo without tracking.'); }
  await startDemo().catch((e) => console.warn('demo failed', e));
  if (!glOK) setStatus('Hair color preview is not available in this browser. You can still see the demo photo and book.');
  else if (tracker) setStatus(lastResult ? 'Demo photo · face found' : 'Demo photo · no face found', true);
  layout();
  $('#start').classList.remove('gone');
})();

$('#startCam').addEventListener('click', async () => {
  try { await startCamera(); $('#start').classList.add('gone'); layout(); setStatus('Look at the camera', true); }
  catch (e) { toast('Camera not available. Using the demo photo.'); $('#start').classList.add('gone'); }
});
$('#startDemo').addEventListener('click', async () => {
  $('#start').classList.add('gone');
  if (video.srcObject) { video.srcObject.getTracks().forEach((tr) => tr.stop()); video.srcObject = null; }
  if (imageTracker) tracker = imageTracker;
  await startDemo().catch(() => {});
  layout();
});

let lastVideoTime = -1;
const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (tracker && source) {
    if (demo) {
      // static photo: detected once
    } else if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const t0 = performance.now();
      let r = null;
      try { r = tracker.detect(video, performance.now()); } catch (e) { /* tracker still switching modes */ }
      perf.trackMs = perf.trackMs * 0.9 + (performance.now() - t0) * 0.1;
      if (r) { lastResult = r; applyPose(r); }
    }
  }
  if (havePose && performance.now() - lastSeen > 700 && !demo) anchor.visible = false;
  if (!demo && source === video && performance.now() - lastSegAt > SEG_INTERVAL_MS) { lastSegAt = performance.now(); runSegmentation(false); }
  if (renderer) renderer.render(scene, camera);
  perf.frames++;
  const now = performance.now();
  if (now - perf.t0 > 1000) { perf.fps = (perf.frames * 1000) / (now - perf.t0); perf.frames = 0; perf.t0 = now; }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

if (wantsBook) setTimeout(() => $('#book').scrollIntoView({ behavior: 'smooth' }), 600);

window.__d = { get realHair() { return realHair; }, state, perf, applyLook, setCompare, composite, bookingLink, get anchor() { return anchor; }, get result() { return lastResult; }, renderer: () => renderer, camera: () => camera, scene: () => scene };
