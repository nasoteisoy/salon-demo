// Style fitting for option D: photographed hair cutouts locked to the live face landmarks.
// Everything is computed in "face units": origin = midpoint of forehead (10) and chin (152),
// x-axis = cheek 234 -> 454 (length fw), y-axis points down the face.
// A style pixel is mapped to the target by: style px -> style face units -> (yaw tweak) -> target px.

export const HIDE_THR = 0.2;
export const HIDE_DIL = 0.006;
export const OVAL = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];

// lm: array of normalized landmarks; W,H: pixel size of that image
export function faceFrame(lm, W, H) {
  const P = (i) => [lm[i].x * W, lm[i].y * H];
  const fh = P(10), chin = P(152), cl = P(234), cr = P(454);
  const o = [(fh[0] + chin[0]) / 2, (fh[1] + chin[1]) / 2];
  let ax = [cr[0] - cl[0], cr[1] - cl[1]];
  const fw = Math.hypot(ax[0], ax[1]);
  ax = [ax[0] / fw, ax[1] / fw];
  let ay = [-ax[1], ax[0]];
  if (ay[1] < 0) ay = [-ay[0], -ay[1]];
  // yaw proxy: nose tip (1) offset from the face centre line, in face units (0 = frontal)
  const n1 = P(1);
  const noseU = ((n1[0] - o[0]) * ax[0] + (n1[1] - o[1]) * ax[1]) / fw;
  return { o, ax, ay, fw, noseU, W, H, lm, P };
}

// 3x3 (row-major) basis: face units -> pixels
export function basis(f) {
  return [f.ax[0] * f.fw, f.ay[0] * f.fw, f.o[0],
          f.ax[1] * f.fw, f.ay[1] * f.fw, f.o[1],
          0, 0, 1];
}
export function mul3(A, B) {
  const C = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  }
  return C;
}
export function inv3(M) {
  const [a, b, c, d, e, f, g, h, i] = M;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const id = 1 / det;
  return [A * id, -(b * i - c * h) * id, (b * f - c * e) * id,
          B * id, (a * i - c * g) * id, -(a * f - c * d) * id,
          C * id, -(a * h - b * g) * id, (a * e - b * d) * id];
}

// Matrix mapping target pixels -> style pixels.
// Yaw tweak in face units: shift the style along u toward the turned side, and squash u a little.
export const YAW = { shift: 1.0, squash: 1.2 };
export function targetToStyle(tf, sf, yaw = YAW, dpitchDeg = 0) {
  const dnu = tf.noseU - sf.noseU;
  const s = Math.max(0.8, 1 - yaw.squash * Math.abs(dnu));
  const d = yaw.shift * dnu;
  // pitch: small vertical slide in face units (chin down -> style up a touch)
  const dv = Math.max(-0.04, Math.min(0.04, -dpitchDeg / 30 * 0.04));
  // F maps style-face-units -> target-face-units: u_t = s * u_s + d, v_t = v_s + dv
  const F = [s, 0, d, 0, 1, dv, 0, 0, 1];
  // style px = Ms * inv(F) * inv(Mt) * target px
  return mul3(basis(sf), mul3(inv3(F), inv3(basis(tf))));
}

// Pitch from the facial transformation matrix (column-major 4x4). Degrees.
export function pitchOf(m) {
  if (!m) return 0;
  const r12 = m[9], r02 = m[8], r22 = m[10];
  return Math.atan2(-r12, Math.hypot(r02, r22)) * 180 / Math.PI;
}

// Fade the style out as the head turns toward profile (nose offset ~0.2 face units is a strong 3/4).
export const TURN_FADE = [0.095, 0.14];
export function styleFadeFor(noseU) {
  const a = Math.abs(noseU);
  // d4: nose offset 0.065 ~ 17 deg, so ~25 deg ~ 0.095: start fading there, gone by ~0.14 (~37 deg)
  const t = Math.min(1, Math.max(0, (a - TURN_FADE[0]) / (TURN_FADE[1] - TURN_FADE[0])));
  return 1 - t * t * (3 - 2 * t);
}

// Scalp polygon: face oval with its upper half stretched up to the cranial vault (top = v of the crown,
// about -1.0 face units), sides unchanged. Used as the "skin" zone when the visitor's own hair is hidden,
// so the gap between a high style hairline and the forehead is skin, not background.
export function scalpPoly(f, top = -1.0, expo = 2.0) {
  const out = [];
  for (const i of OVAL) {
    const p = f.P(i);
    const dx = p[0] - f.o[0], dy = p[1] - f.o[1];
    const uu = (dx * f.ax[0] + dy * f.ax[1]) / f.fw;
    const vv = (dx * f.ay[0] + dy * f.ay[1]) / f.fw;
    let v2 = vv;
    if (vv < 0) {
      const t = Math.min(1, (-vv) / 0.62);
      const k = 1 + (top / (-0.62) - 1) * Math.pow(t, expo);
      v2 = vv * k;
    }
    out.push([f.o[0] + (uu * f.ax[0] + v2 * f.ay[0]) * f.fw, f.o[1] + (uu * f.ax[1] + v2 * f.ay[1]) * f.fw]);
  }
  return out;
}

// Head polygon: face oval expanded toward the cranial vault (skull), in target pixels.
export function headPoly(f, growTop = 0.10, growSide = 0.03) {
  const out = [];
  for (const i of OVAL) {
    const p = f.P(i);
    const dx = p[0] - f.o[0], dy = p[1] - f.o[1];
    const uu = (dx * f.ax[0] + dy * f.ax[1]) / f.fw;
    const vv = (dx * f.ay[0] + dy * f.ay[1]) / f.fw;
    const c = [0, 0.15];
    const up = Math.min(1, Math.max(0, (-vv) / 0.62));
    const k = 1 + growTop * up;
    const side = Math.min(1, Math.max(0, (Math.abs(uu) - 0.3) / 0.2)) * Math.min(1, Math.max(0, (-vv + 0.2) / 0.4));
    const ku = k + growSide * side;
    const u2 = c[0] + (uu - c[0]) * ku, v2 = c[1] + (vv - c[1]) * k;
    out.push([f.o[0] + (u2 * f.ax[0] + v2 * f.ay[0]) * f.fw, f.o[1] + (u2 * f.ax[1] + v2 * f.ay[1]) * f.fw]);
  }
  return out;
}

function median3(list) {
  if (!list.length) return null;
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const v = list.map((p) => p[c]).sort((a, b) => a - b);
    out[c] = v[v.length >> 1];
  }
  return out;
}

// Cheek skin colour of an image (average of both cheeks), 0..1 RGB.
export function cheekSkin(imgData, W, H, f) {
  const cols = [];
  for (const i of [205, 425]) {
    const p = f.P(i); const r = Math.max(2, Math.round(f.fw * 0.035));
    const list = [];
    for (let y = Math.max(0, Math.round(p[1]) - r); y < Math.min(H, Math.round(p[1]) + r); y++)
      for (let x = Math.max(0, Math.round(p[0]) - r); x < Math.min(W, Math.round(p[0]) + r); x++) {
        const k = (y * W + x) * 4;
        list.push([imgData[k], imgData[k + 1], imgData[k + 2]]);
      }
    const m = median3(list); if (m) cols.push(m);
  }
  if (!cols.length) return [0.8, 0.62, 0.52];
  return [0, 1, 2].map((c) => cols.reduce((s, v) => s + v[c], 0) / cols.length / 255);
}

// Build the fill plate (what shows where the visitor's own hair is hidden) and aux masks.
// Work resolution: ~180 px wide. srcCanvas: the current source drawn at full size (any canvas/img/video).
export function buildPlates(srcEl, srcW, srcH, mask, tf, bangs) {
  const sw = 180, sh = Math.round(180 * srcH / srcW);
  const c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(srcEl, 0, 0, sw, sh);
  const img = ctx.getImageData(0, 0, sw, sh).data;
  const kx = sw / srcW, ky = sh / srcH;
  // hair mask resampled (nearest) to work grid
  const hm = new Float32Array(sw * sh);
  if (mask) {
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const mx = Math.min(mask.w - 1, Math.floor((x + 0.5) * mask.w / sw));
      const my = Math.min(mask.h - 1, Math.floor((y + 0.5) * mask.h / sh));
      hm[y * sw + x] = mask.data[my * mask.w + mx];
    }
  }
  // scaled face frame
  const f = { o: [tf.o[0] * kx, tf.o[1] * ky], ax: tf.ax, ay: tf.ay, fw: tf.fw * kx };
  const uv = (x, y) => {
    const dx = x - f.o[0], dy = y - f.o[1];
    return [(dx * f.ax[0] + dy * f.ax[1]) / f.fw, (dx * f.ay[0] + dy * f.ay[1]) / f.fw];
  };
  // ---- background known: corner luminance seed, connected to top / upper sides ----
  const L = new Float32Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) L[i] = (img[i * 4] + img[i * 4 + 1] + img[i * 4 + 2]) / 3;
  const seeds = [];
  for (let y = 2; y < Math.min(sh, 22); y++) for (let x = 2; x < 22; x++) { seeds.push(L[y * sw + x]); seeds.push(L[y * sw + (sw - 1 - x)]); }
  seeds.sort((a, b) => a - b);
  const seed = seeds[seeds.length >> 1];
  const cand = new Uint8Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) cand[i] = (hm[i] < 0.08 && Math.abs(Math.log((L[i] + 5) / (seed + 5))) < 0.25) ? 1 : 0;
  const bgk = new Uint8Array(sw * sh);
  const stack = [];
  const push = (x, y) => { const i = y * sw + x; if (cand[i] && !bgk[i]) { bgk[i] = 1; stack.push(i); } };
  for (let x = 0; x < sw; x++) push(x, 0);
  for (let y = 0; y < sh / 2; y++) { push(0, y); push(sw - 1, y); }
  while (stack.length) {
    const i = stack.pop(); const x = i % sw, y = (i / sw) | 0;
    if (x > 0) push(x - 1, y); if (x < sw - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < sh - 1) push(x, y + 1);
  }
  // ---- per-row background colour from left/right border strips, interpolated ----
  const bw = Math.max(3, Math.round(sw / 24));
  const left = new Array(sh).fill(null), right = new Array(sh).fill(null);
  for (let y = 0; y < sh; y++) {
    const ll = [], rr = [];
    for (let x = 0; x < bw; x++) { if (bgk[y * sw + x]) { const k = (y * sw + x) * 4; ll.push([img[k], img[k + 1], img[k + 2]]); } }
    for (let x = sw - bw; x < sw; x++) { if (bgk[y * sw + x]) { const k = (y * sw + x) * 4; rr.push([img[k], img[k + 1], img[k + 2]]); } }
    if (ll.length >= bw * 0.4) left[y] = median3(ll);
    if (rr.length >= bw * 0.4) right[y] = median3(rr);
  }
  const fillGaps = (arr) => {
    const ok = arr.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    if (!ok.length) return arr.map(() => [seed, seed, seed]);
    return arr.map((v, i) => {
      if (v) return v;
      let lo = ok[0], hi = ok[ok.length - 1];
      for (const j of ok) { if (j <= i) lo = j; if (j >= i) { hi = j; break; } }
      if (i <= ok[0]) return arr[ok[0]];
      if (i >= ok[ok.length - 1]) return arr[ok[ok.length - 1]];
      const t = (i - lo) / Math.max(1, hi - lo);
      return [0, 1, 2].map((c2) => arr[lo][c2] * (1 - t) + arr[hi][c2] * t);
    });
  };
  const smoothRows = (arr, r = 4) => arr.map((_, i) => {
    const acc = [0, 0, 0]; let n = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(sh - 1, i + r); j++) { for (let c2 = 0; c2 < 3; c2++) acc[c2] += arr[j][c2]; n++; }
    return acc.map((v) => v / n);
  });
  const Lc = smoothRows(fillGaps(left)), Rc = smoothRows(fillGaps(right));
  // ---- clothes colour: dominant colour in the lower 20% strip, excluding hair ----
  const vals = [];
  for (let y = Math.round(sh * 0.8); y < sh; y++) for (let x = 0; x < sw; x++) {
    const i = y * sw + x; if (hm[i] < 0.05 && !bgk[i]) { const k = i * 4; vals.push([img[k], img[k + 1], img[k + 2]]); }
  }
  let clothes = null;
  if (vals.length > 30) {
    const bins = new Map();
    for (const v of vals) { const key = (v[0] >> 4) * 256 + (v[1] >> 4) * 16 + (v[2] >> 4); const b = bins.get(key) || []; b.push(v); bins.set(key, b); }
    let best = null;
    for (const b of bins.values()) if (!best || b.length > best.length) best = b;
    clothes = median3(best);
  }
  if (!clothes) { const k = ((sh - 2) * sw + (sw >> 1)) * 4; clothes = [img[k], img[k + 1], img[k + 2]]; }
  // ---- skin: forehead point ----
  const fp = [tf.o[0] + tf.ay[0] * tf.fw * 0.12, tf.o[1] + tf.ay[1] * tf.fw * 0.12];
  const fx = Math.round(fp[0] * kx), fy = Math.round(fp[1] * ky);
  const sl = [];
  for (let y = Math.max(0, fy - 4); y < Math.min(sh, fy + 4); y++) for (let x = Math.max(0, fx - 9); x < Math.min(sw, fx + 9); x++) {
    const k = (y * sw + x) * 4; sl.push([img[k], img[k + 1], img[k + 2]]);
  }
  const skin = median3(sl) || [200, 160, 135];

  // ---- face protection: face oval shrunk 3%, feathered; bangs allowed on the forehead above v=-0.22 ----
  const oval = OVAL.map((i) => [tf.lm[i].x * srcW * kx, tf.lm[i].y * srcH * ky]);
  const pc = document.createElement('canvas'); pc.width = sw; pc.height = sh;
  const pctx = pc.getContext('2d', { willReadFrequently: true });
  pctx.fillStyle = '#fff'; pctx.beginPath();
  oval.forEach((p, i) => (i ? pctx.lineTo(p[0], p[1]) : pctx.moveTo(p[0], p[1])));
  pctx.closePath(); pctx.fill();
  // shrink by eroding ~3% fw: draw black outline? simpler: scale polygon toward its centroid
  const cx0 = oval.reduce((s, p) => s + p[0], 0) / oval.length, cy0 = oval.reduce((s, p) => s + p[1], 0) / oval.length;
  const shrink = 1 - 0.06;
  pctx.clearRect(0, 0, sw, sh);
  pctx.filter = 'blur(1px)';
  pctx.beginPath();
  oval.forEach((p, i) => { const x = cx0 + (p[0] - cx0) * shrink, y = cy0 + (p[1] - cy0) * shrink; i ? pctx.lineTo(x, y) : pctx.moveTo(x, y); });
  pctx.closePath(); pctx.fill();
  const protA = pctx.getImageData(0, 0, sw, sh).data;

  // ---- d4: own hair to hide: higher threshold (drops weak streaks / ear spill), dilate only slightly ----
  const own = new Float32Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) own[i] = hm[i] > HIDE_THR ? 1 : 0;
  const dil = Math.max(1, Math.round(sw * HIDE_DIL));
  const tmpD = new Float32Array(sw * sh);
  const ownD = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let m = 0;
    for (let i2 = -dil; i2 <= dil && !m; i2++) { const xx = x + i2; if (xx >= 0 && xx < sw && own[y * sw + xx]) m = 1; }
    tmpD[y * sw + x] = m;
  }
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let m = 0;
    for (let j = -dil; j <= dil && !m; j++) { const yy = y + j; if (yy >= 0 && yy < sh && tmpD[yy * sw + x]) m = 1; }
    ownD[y * sw + x] = m;
  }
  const ownB = new Float32Array(sw * sh);
  const br = 1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let s = 0, n = 0;
    for (let j = -br; j <= br; j++) for (let i2 = -br; i2 <= br; i2++) {
      const yy = y + j, xx = x + i2; if (yy < 0 || xx < 0 || yy >= sh || xx >= sw) continue;
      s += ownD[yy * sw + xx]; n++;
    }
    ownB[y * sw + x] = s / n;
  }

  // ---- d4 geometric body: face oval (head skin), neck column from the jaw, shoulders flaring out ----
  const ovalFull = document.createElement('canvas'); ovalFull.width = sw; ovalFull.height = sh;
  const ofx = ovalFull.getContext('2d', { willReadFrequently: true });
  ofx.fillStyle = '#fff'; ofx.beginPath();
  oval.forEach((p, i) => (i ? ofx.lineTo(p[0], p[1]) : ofx.moveTo(p[0], p[1])));
  ofx.closePath(); ofx.fill();
  const ovalA = ofx.getImageData(0, 0, sw, sh).data;

  const uvOf = (i) => { const p = tf.P(i); return uv(p[0] * kx, p[1] * ky); };
  const nlc = uvOf(136)[0], nrc = uvOf(365)[0];
  const nc = (nlc + nrc) / 2, hw = Math.abs(nrc - nlc) / 2 * 1.08;
  const vSh = 1.02;

  // pixel reader
  const px = (x, y) => { const k = (Math.min(sh - 1, Math.max(0, y)) * sw + Math.min(sw - 1, Math.max(0, x))) * 4; return [img[k], img[k + 1], img[k + 2]]; };
  const toPx = (u, v) => [f.o[0] + (u * f.ax[0] + v * f.ay[0]) * f.fw, f.o[1] + (u * f.ax[1] + v * f.ay[1]) * f.fw];
  const medAt = (us, v) => {
    const cols = [];
    for (const u of us) { const q = toPx(u, v); cols.push(px(Math.round(q[0]), Math.round(q[1]))); }
    return median3(cols);
  };
  const chroma = (c) => { const s = c[0] + c[1] + c[2] + 1e-3; return [c[0] / s, c[1] / s, c[2] / s]; };
  const us = []; for (let i = 0; i < 9; i++) us.push(nc - hw * 0.5 + (hw * i) / 8);
  const prof = [];
  for (let v = 0.75; v < 2.4; v += 0.03) prof.push([v, medAt(us, v)]);
  const refL = prof.filter((p) => p[1] && p[0] > 0.8 && p[0] < 1.0).map((p) => p[1]);
  const ref = median3(refL) || [200, 160, 135];
  let vcl = null;
  for (const [v, c] of prof) {
    if (!c || v < 1.0) continue;
    const ca = chroma(c), cr = chroma(ref);
    const d = (Math.abs(ca[0] - cr[0]) + Math.abs(ca[1] - cr[1]) + Math.abs(ca[2] - cr[2])) * 255 + 0.3 * Math.abs((c[0] + c[1] + c[2] - ref[0] - ref[1] - ref[2]) / 3);
    if (d > 22) { vcl = v; break; }
  }
  if (vcl === null) vcl = 1.35;
  // neck skin (below the jaw, above the clothing line), excluding own hair
  const ns = [];
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const [u, v] = uv(x + 0.5, y + 0.5);
    if (Math.abs(u - nc) < hw * 0.6 && v > 0.72 && v < Math.min(1.05, vcl - 0.1) && hm[y * sw + x] < 0.1) ns.push(px(x, y));
  }
  const neckSkin = ns.length > 20 ? median3(ns) : ref;
  const cs = [];
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const [u, v] = uv(x + 0.5, y + 0.5);
    if (v > vcl + 0.15 && v < vcl + 0.6 && Math.abs(u - nc) < 0.8 && hm[y * sw + x] < 0.1) cs.push(px(x, y));
  }
  const clothesB = cs.length > 20 ? median3(cs) : clothes;
  // cheek skin for the head
  const ch = [];
  for (const i of [205, 425]) {
    const p = tf.P(i); const r = Math.max(2, Math.round(f.fw * 0.035));
    for (let y = Math.round(p[1] * ky) - r; y < Math.round(p[1] * ky) + r; y++) for (let x = Math.round(p[0] * kx) - r; x < Math.round(p[0] * kx) + r; x++) if (x >= 0 && y >= 0 && x < sw && y < sh) ch.push(px(x, y));
  }
  const cheek = ch.length ? median3(ch) : skin;

  const plate = ctx.createImageData(sw, sh);
  const aux = ctx.createImageData(sw, sh);
  const raw = new Float32Array(sw * sh * 3);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const i = y * sw + x;
    const [u, v] = uv(x + 0.5, y + 0.5);
    const tx = Math.min(1, Math.max(0, (x - bw / 2) / (sw - bw)));
    const bg = [0, 1, 2].map((c2) => Lc[y][c2] * (1 - tx) + Rc[y][c2] * tx);
    const inOval = ovalA[i * 4 + 3] > 127;
    const t = Math.min(1, Math.max(0, (v - vSh) / 0.28));
    const inNeck = Math.abs(u - nc) <= hw && v > 0.3;
    const inShoulder = Math.abs(u - nc) <= hw + t * 1.6 && v >= vSh;
    const full = v >= vSh + 0.28;
    const inBody = inOval || inNeck || inShoulder || full;
    let col;
    if (inOval) col = cheek;
    else if (inBody) col = v < vcl ? neckSkin : clothesB;
    else col = bg;
    for (let c2 = 0; c2 < 3; c2++) raw[i * 3 + c2] = col[c2];
    let prot = protA[i * 4 + 3] / 255;
    if (bangs && v < -0.22) prot = 0;
    aux.data[i * 4] = Math.round(ownB[i] * 255);
    aux.data[i * 4 + 1] = Math.round(prot * 255);
    aux.data[i * 4 + 2] = 0;
    aux.data[i * 4 + 3] = 255;
  }
  // light blur of the plate (as in the prototype)
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const i = y * sw + x;
    for (let c2 = 0; c2 < 3; c2++) {
      let s = 0, n = 0;
      for (let j = -1; j <= 1; j++) for (let i2 = -1; i2 <= 1; i2++) {
        const yy = y + j, xx = x + i2; if (yy < 0 || xx < 0 || yy >= sh || xx >= sw) continue;
        s += raw[(yy * sw + xx) * 3 + c2]; n++;
      }
      plate.data[i * 4 + c2] = s / n;
    }
    plate.data[i * 4 + 3] = 255;
  }
  const plateC = document.createElement('canvas'); plateC.width = sw; plateC.height = sh;
  plateC.getContext('2d').putImageData(plate, 0, 0);
  const auxC = document.createElement('canvas'); auxC.width = sw; auxC.height = sh;
  auxC.getContext('2d').putImageData(aux, 0, 0);
  return { plate: plateC, aux: auxC };
}

// Cut hair out of an uploaded photo: returns {canvas (RGBA), frame, skin} or null.
export function cutHairFromPhoto(imgEl, W, H, mask, lm) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imgEl, 0, 0, W, H);
  const id = ctx.getImageData(0, 0, W, H);
  const d = id.data;
  const hm = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const mx = Math.min(mask.w - 1, Math.floor((x + 0.5) * mask.w / W));
    const my = Math.min(mask.h - 1, Math.floor((y + 0.5) * mask.h / H));
    hm[y * W + x] = mask.data[my * mask.w + mx];
  }
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // background colour from corners
  const corners = [];
  for (let y = 3; y < 30; y++) for (let x = 3; x < 30; x++) for (const xx of [x, W - 1 - x]) { const k = (y * W + xx) * 4; corners.push([d[k], d[k + 1], d[k + 2]]); }
  const bg = median3(corners) || [200, 200, 200];
  for (let i = 0; i < W * H; i++) {
    const a = ss(0.25, 0.75, hm[i]);
    const k = i * 4;
    if (a > 0.02 && a < 0.98) {
      for (let c2 = 0; c2 < 3; c2++) d[k + c2] = Math.min(255, Math.max(0, (d[k + c2] - (1 - a) * bg[c2]) / Math.max(a, 0.15)));
    }
    d[k + 3] = Math.round(a * 255);
  }
  ctx.putImageData(id, 0, 0);
  const f = faceFrame(lm, W, H);
  return { canvas: c, frame: f, skin: cheekSkin(d, W, H, f) };
}

// ---- d4: per-side anchoring -------------------------------------------------------------
// Side contour of the face oval, split left/right (in face units, sorted by v).
export const OVAL_LEFT = [109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148];
export const OVAL_RIGHT = [338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377];
export function sideCurvesFromLm(f) {
  const get = (ids) => ids.map((i) => { const p = f.P(i); const dx = p[0] - f.o[0], dy = p[1] - f.o[1]; return [(dx * f.ax[0] + dy * f.ax[1]) / f.fw, (dx * f.ay[0] + dy * f.ay[1]) / f.fw]; }).sort((a, b) => a[1] - b[1]);
  return [get(OVAL_LEFT), get(OVAL_RIGHT)];
}
export function uAt(pts, v) {
  if (!pts || !pts.length) return 0;
  if (v <= pts[0][1]) return pts[0][0];
  if (v >= pts[pts.length - 1][1]) return pts[pts.length - 1][0];
  for (let i = 1; i < pts.length; i++) {
    if (v <= pts[i][1]) { const t = (v - pts[i - 1][1]) / Math.max(1e-6, pts[i][1] - pts[i - 1][1]); return pts[i - 1][0] * (1 - t) + pts[i][0] * t; }
  }
  return pts[pts.length - 1][0];
}
// Per-side horizontal scale: maps the style's own face-oval side onto the target's face-oval side,
// each side separately, at cheek level (v = -0.1). Constant per side (a v-dependent mesh made streaks).
export function perSideK(styleSides, targetSides, vref = -0.1) {
  const [sL, sR] = styleSides, [tL, tR] = targetSides;
  const kL = uAt(sL, vref) / Math.min(uAt(tL, vref), -0.05);
  const kR = uAt(sR, vref) / Math.max(uAt(tR, vref), 0.05);
  const cl = (k) => Math.min(2.0, Math.max(0.5, k));
  return [cl(kL), cl(kR)];
}
