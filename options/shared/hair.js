// Bloom Salon 3D options — shared strand-card hair + rigid mannequin.
// Hair is built from thousands of thin tapered strand cards lit with a
// Kajiya-Kay style anisotropic shader, so it reads as hair, not a blob.
import * as THREE from 'three';

// ---------- seeded random ----------
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- colours (made-up shade names) ----------
export const HAIR_COLORS = {
  espresso: { label: 'Espresso', root: 0x120b08, tip: 0x3a2417, spec: 0.55 },
  chestnut: { label: 'Chestnut', root: 0x2a140b, tip: 0x7a4426, spec: 0.6 },
  honey: { label: 'Honey', root: 0x5a3818, tip: 0xd9a65e, spec: 0.7 },
  copper: { label: 'Copper', root: 0x5a1e0c, tip: 0xc8582a, spec: 0.65 },
  platinum: { label: 'Platinum', root: 0x8f8778, tip: 0xeee6d6, spec: 0.75 },
  rose: { label: 'Rose', root: 0x6a3040, tip: 0xe7a2b0, spec: 0.7 },
};

// ---------- hair material ----------
export function createHairMaterial(colorKey = 'chestnut', opts = {}) {
  const c = HAIR_COLORS[colorKey] || HAIR_COLORS.chestnut;
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: opts.wind ?? 0.6 },
      uFlow: { value: opts.flow ?? 0.0 },
      uPulse: { value: -10 },
      uRoot: { value: new THREE.Color(c.root) },
      uTip: { value: new THREE.Color(c.tip) },
      uSpec: { value: c.spec },
      uLightDir: { value: new THREE.Vector3(0.5, 0.9, 0.7).normalize() },
      uLightColor: { value: new THREE.Color(opts.light ?? 0xfff3e6) },
      uRimDir: { value: new THREE.Vector3(-0.6, 0.3, -0.8).normalize() },
      uRimColor: { value: new THREE.Color(opts.rim ?? 0xffd7b0) },
      uAmbient: { value: opts.ambient ?? 0.32 },
      uCompress: { value: 0 },
      uRoot2: { value: new THREE.Color(c.root) },
      uTip2: { value: new THREE.Color(c.tip) },
      uMix: { value: 0 },
      uMixMode: { value: 0 },
      uMixPos: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aT;
      attribute vec3 aS;
      attribute vec2 aUV;
      attribute float aRnd;
      attribute float aCapT;
      uniform float uTime, uWind, uFlow, uCompress;
      varying vec3 vT, vPos;
      varying vec2 vUV;
      varying float vRnd, vCapT;
      void main() {
        vec3 p = position;
        float v = aUV.y;
        float sway = uWind * v * v;
        float ph = aRnd * 6.2831;
        p += vec3(sin(uTime * 1.3 + ph + p.y * 2.0), 0.0, cos(uTime * 1.1 + ph + p.y * 1.7)) * sway * 0.035;
        vec3 nrm = normalize(cross(aT, aS));
        float w = sin(uTime * 1.8 - v * 7.0 + ph * 0.25);
        p += (aS * w + nrm * cos(uTime * 1.4 - v * 5.0 + ph * 0.25)) * uFlow * (0.15 + v);
        if (uCompress > 0.0) {
          // tuck the hair under a cap: pull off-scalp points back onto a slightly larger skull
          vec3 c = vec3(p.x, p.y, p.z + 0.02);
          vec3 q = c / vec3(0.9, 1.08, 1.0);
          float l = length(q);
          float k = uCompress * smoothstep(0.0, 0.3, aCapT);
          if (l > 1.05) { vec3 onSkull = c * (1.05 / l); p = mix(p, vec3(onSkull.x, onSkull.y, onSkull.z - 0.02), k); }
        }
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vPos = wp.xyz;
        vCapT = aCapT;
        vT = normalize(mat3(modelMatrix) * aT);
        vUV = aUV;
        vRnd = aRnd;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uRoot, uTip, uLightDir, uLightColor, uRimDir, uRimColor;
      uniform float uSpec, uAmbient, uPulse, uCompress;
      uniform vec3 uRoot2, uTip2;
      uniform float uMix, uMixMode, uMixPos;
      varying float vCapT;
      varying vec3 vT, vPos;
      varying vec2 vUV;
      varying float vRnd;
      float kk(vec3 T, vec3 H, float e) {
        float d = dot(T, H);
        return pow(sqrt(max(0.0, 1.0 - d * d)), e);
      }
      void main() {
        vec3 V = normalize(cameraPosition - vPos);
        vec3 T = normalize(vT);
        vec3 L = normalize(uLightDir);
        float tl = dot(T, L);
        float diff = mix(0.25, 0.85, sqrt(max(0.0, 1.0 - tl * tl)));
        float tv = smoothstep(0.0, 1.0, vUV.y);
        vec3 base = mix(uRoot, uTip, tv);
        if (uMix > 0.0) {
          // color mix: mode 0 = even blend, mode 1 = ombre (color 1 at roots -> color 2 at tips)
          vec3 b2 = mix(uRoot2, uTip2, tv);
          float w = uMixMode < 0.5 ? uMix : smoothstep(uMixPos - 0.22, uMixPos + 0.22, vUV.y);
          base = mix(base, b2, w);
        }
        base *= 0.72 + 0.5 * vRnd;
        float across = abs(vUV.x * 2.0 - 1.0);
        float edge = 1.0 - across * across * 0.5;
        float ao = mix(0.45, 1.0, smoothstep(0.0, 0.3, vUV.y));
        vec3 col = base * (uAmbient + uLightColor * diff) * edge * ao;
        vec3 H1 = normalize(L + V);
        vec3 T2 = normalize(T + V * 0.25);
        float s1 = kk(T, H1, 90.0);
        float s2 = kk(T2, H1, 40.0);
        col += uLightColor * s1 * uSpec * 0.4 * (0.4 + 0.6 * vRnd) * ao;
        col += base * s2 * uSpec * 0.55 * ao;
        float rim = kk(T, normalize(normalize(uRimDir) + V), 30.0);
        col += uRimColor * rim * 0.1 * ao;
        if (uCompress > 0.0) col *= 1.0 - 0.55 * uCompress * smoothstep(0.0, 0.3, vCapT);
        float band = exp(-pow((vUV.y - uPulse) * 9.0, 2.0));
        col += uLightColor * band * 0.6 * (0.5 + vRnd);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function setHairColor(mat, colorKey) {
  const c = HAIR_COLORS[colorKey];
  if (!c) return;
  mat.uniforms.uRoot.value.set(c.root);
  mat.uniforms.uTip.value.set(c.tip);
  mat.uniforms.uSpec.value = c.spec;
}

// ---------- strand cards -> one BufferGeometry ----------
// strands: [{ pts:[Vector3], sides:[Vector3] | null, width, rnd }]
export function buildStrandGeometry(strands, sideFn) {
  let nv = 0, ni = 0;
  for (const s of strands) { nv += s.pts.length * 2; ni += (s.pts.length - 1) * 6; }
  const pos = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), side = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2), rnd = new Float32Array(nv), capT = new Float32Array(nv);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, k = 0;
  const T = new THREE.Vector3(), S = new THREE.Vector3(), O = new THREE.Vector3();
  for (const s of strands) {
    const n = s.pts.length;
    const base = v;
    s.hf = 0;
    for (let i = 0; i < n; i++) if (onScalp(s.pts[i])) s.hf = i / (n - 1);
    for (let i = 0; i < n; i++) {
      const p = s.pts[i];
      const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(n - 1, i + 1)];
      T.subVectors(b, a).normalize();
      if (s.sides) S.copy(s.sides[i]);
      else { sideFn(p, O); S.crossVectors(T, O); }
      if (S.lengthSq() < 1e-8) S.set(1, 0, 0);
      S.normalize();
      const t = i / (n - 1);
      const w = s.width * (1 - 0.65 * t * t) * 0.5;
      for (let e = 0; e < 2; e++) {
        const sg = e === 0 ? -1 : 1;
        pos[v * 3] = p.x + S.x * w * sg; pos[v * 3 + 1] = p.y + S.y * w * sg; pos[v * 3 + 2] = p.z + S.z * w * sg;
        tan[v * 3] = T.x; tan[v * 3 + 1] = T.y; tan[v * 3 + 2] = T.z;
        side[v * 3] = S.x; side[v * 3 + 1] = S.y; side[v * 3 + 2] = S.z;
        uv[v * 2] = e; uv[v * 2 + 1] = t;
        rnd[v] = s.rnd;
        capT[v] = t - (s.hf || 0);
        v++;
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2;
      idx[k++] = a + 1; idx[k++] = a + 3; idx[k++] = a + 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(tan, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(side, 3));
  g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
  g.setAttribute('aCapT', new THREE.BufferAttribute(capT, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  // per-strand index ranges + where the strand leaves the scalp (for length trimming)
  const ranges = [];
  let base = 0, k0 = 0;
  for (const s of strands) {
    const n = s.pts.length;
    const segs = n - 1;
    let hf = 0;
    for (let i = 0; i < n; i++) if (onScalp(s.pts[i])) hf = i / segs;
    ranges.push({ start: k0, count: segs * 6, segs, hf });
    k0 += segs * 6;
    base += n * 2;
  }
  g.userData.ranges = ranges;
  return g;
}

function onScalp(p) {
  const qx = p.x / (HEAD.rx + 0.07), qy = p.y / (HEAD.ry + 0.07), qz = (p.z + 0.02) / (HEAD.rz + 0.07);
  return Math.hypot(qx, qy, qz) < 1;
}

// Trim (cut segments) or reveal extensions by rewriting the index buffer.
// trimAt: fraction of the free (off-scalp) part kept, 1 = default length, <1 = shorter.
// extAt: 0 = default tip .. 1 = full built extension.
export function applyStrandLength(geo, trimAt = 1, extAt = 0) {
  const ranges = geo.userData.ranges;
  if (!ranges) return;
  const src = geo.userData.srcIndex || (geo.userData.srcIndex = geo.index.array.slice());
  const dst = geo.index.array;
  let k = 0;
  for (const r of ranges) {
    const free = 1 - r.hf;
    // default tip is where extAt=0; extension adds the rest
    const defaultTip = r.defaultTip ?? 1;
    let end = trimAt >= 1
      ? defaultTip + (1 - defaultTip) * extAt
      : r.hf + free * defaultTip * trimAt;
    end = Math.max(0.02, Math.min(1, end));
    const segs = Math.max(1, Math.round(end * r.segs));
    const n = segs * 6;
    dst.set(src.subarray(r.start, r.start + n), k);
    k += n;
  }
  geo.setDrawRange(0, k);
  geo.index.needsUpdate = true;
}

// ---------- head shape (used for hair collision) ----------
export const HEAD = { rx: 0.9, ry: 1.08, rz: 1.0 };
const tmp = new THREE.Vector3();

function collide(p, m) {
  // skull ellipsoid
  const qx = p.x / (HEAD.rx + m), qy = p.y / (HEAD.ry + m), qz = (p.z + 0.02) / (HEAD.rz + m);
  const l = Math.hypot(qx, qy, qz);
  if (l < 1) { p.x /= l; p.y /= l; p.z = (p.z + 0.02) / l - 0.02; }
  // neck
  if (p.y < -0.6 && p.y > -1.75) {
    const r = Math.hypot(p.x, p.z + 0.08), nr = 0.46 + m * 0.6;
    if (r < nr) { const f = nr / Math.max(r, 1e-4); p.x *= f; p.z = (p.z + 0.08) * f - 0.08; }
  }
  // shoulders / bust
  const sx = p.x / (1.75 + m), sy = (p.y + 2.25) / (0.75 + m), sz = (p.z + 0.05) / (0.85 + m);
  const sl = Math.hypot(sx, sy, sz);
  if (sl < 1) { p.x /= sl; p.y = (p.y + 2.25) / sl - 2.25; p.z = (p.z + 0.05) / sl - 0.05; }
  // keep hair off the face
  if (p.z > 0.25 && p.y < 0.5 && p.y > -1.2 && Math.abs(p.x) < 0.72) {
    p.x = Math.sign(p.x || 1) * 0.72;
  }
}

function hairMask(d, style) {
  if (style === 'fade') { if (d.y < -0.2 && d.z > -0.5) return false; }
  if (d.z > 0.3 && d.y < 0.48) return false;               // face
  if (d.z > 0.55 && d.y < 0.62) return false;               // forehead hairline
  if (Math.abs(d.x) > 0.62 && d.y < 0.08 && d.z > -0.35) return false; // ears / sideburns
  if (d.y < -0.42) return false;                            // below nape
  if (d.z > -0.2 && d.y < -0.15) return false;
  return true;
}

function sampleRoots(count, style, rand) {
  const out = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const total = Math.floor(count * 2.4);
  for (let i = 0; i < total && out.length < count; i++) {
    const y = 1 - (i + 0.5) / total * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i + rand() * 0.3;
    const d = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
    if (!hairMask(d, style)) continue;
    out.push({ d, p: new THREE.Vector3(d.x * HEAD.rx, d.y * HEAD.ry, d.z * HEAD.rz - 0.02).multiplyScalar(1.004) });
  }
  return out;
}

function resample(pts, n) {
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const L = lens[lens.length - 1] || 1e-4;
  const out = [];
  let j = 1;
  for (let i = 0; i < n; i++) {
    const target = (i / (n - 1)) * L;
    while (j < pts.length - 1 && lens[j] < target) j++;
    const a = pts[j - 1], b = pts[j];
    const seg = lens[j] - lens[j - 1] || 1e-4;
    out.push(new THREE.Vector3().lerpVectors(a, b, THREE.MathUtils.clamp((target - lens[j - 1]) / seg, 0, 1)));
  }
  return out;
}

// Grow a strand along the head with gravity, combing and collision.
function grow(root, opts, rand) {
  const { length, step = 0.05, gravity = 1, comb, lift = 0.4, margin = 0.04, cutY = -99, seek = null, seekStop = 0.12, drape = 1, extend = 0, curlExt = 0 } = opts;
  const p = root.p.clone();
  const outN = root.d.clone();
  const pts = [p.clone()];
  const dir = outN.clone().multiplyScalar(lift).add(comb(root, p)).normalize();
  let travelled = 0, m = margin * 0.35;
  while (travelled < length) {
    const c = comb(root, p);
    if (seek) {
      tmp.subVectors(seek, p);
      if (tmp.length() < seekStop) break;
      dir.addScaledVector(tmp.normalize(), 0.55);
    } else {
      const combK = Math.max(0, 1 - travelled / 0.45);
      dir.addScaledVector(c, 0.14 * combK);
      dir.y -= gravity * step * (1.2 + 3.0 * (1 - combK));
      if (p.y > -0.9 && p.y < 0.6) { dir.x -= p.x * 0.05 * drape; dir.z -= (p.z + 0.15) * 0.05 * drape; }
    }
    dir.normalize();
    p.addScaledVector(dir, step);
    m = Math.min(margin, m + margin * 0.25);
    collide(p, m);
    pts.push(p.clone());
    travelled += step;
    if (p.y < cutY) break;
  }
  if (extend > 0 && !seek) {
    // extra tail below the normal tip so a length slider can extend hair (D)
    let e = 0, ph = rand() * 6.283;
    while (e < extend) {
      const sway = curlExt ? Math.sin(e * 9 + ph) * curlExt : 0;
      dir.set(sway * 0.25, -1, sway * 0.1 + 0.02).normalize();
      dir.lerp(new THREE.Vector3(0, -1, 0), 0.5).normalize();
      p.addScaledVector(dir, step);
      collide(p, 0.03);
      pts.push(p.clone());
      e += step;
    }
  }
  return pts;
}

function frameOffset(pts, fn) {
  // apply an offset in a per-point frame (T, A, B) — used for waves / curls
  const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3();
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    T.subVectors(b, a).normalize();
    up.set(pts[i].x, 0, pts[i].z).normalize();
    if (up.lengthSq() < 0.1) up.set(0, 0, 1);
    A.crossVectors(T, up).normalize();
    B.crossVectors(T, A).normalize();
    const t = i / (pts.length - 1);
    const [oa, ob] = fn(t, i);
    out.push(pts[i].clone().addScaledVector(A, oa).addScaledVector(B, ob));
  }
  return out;
}

const sideComb = (part = 0.18) => (root, p) => {
  const sx = Math.sign(root.p.x - part) || 1;
  const v = new THREE.Vector3(sx * 0.55, -0.35, -0.2);
  if (root.d.z < -0.2) v.set(root.d.x * 0.5, -0.4, -0.8);
  return v.normalize();
};
const outwardComb = () => (root) => new THREE.Vector3(root.d.x, -0.15, root.d.z).normalize();

// ---------- styles ----------
export const STYLES = {
  waves: { label: 'Long Waves' },
  bob: { label: 'Bob' },
  curls: { label: 'Curls' },
  braids: { label: 'Braid' },
  fade: { label: 'Fade' },
  updo: { label: 'Updo' },
};

export function buildHairStrands(style, density = 1, seed = 7, ext = {}) {
  const EX = ext.extend ?? 0, CX = ext.curlExt ?? 0;
  const rand = rng(seed);
  const strands = [];
  const W = 0.032;
  const add = (pts, n, width = W, rnd = rand()) => strands.push({ pts: resample(pts, n), width, rnd });

  if (style === 'waves') {
    for (const r of sampleRoots(Math.floor(2600 * density), style, rand)) {
      const front = r.d.z > 0;
      const pts = grow(r, { length: 2.05 + rand() * 0.35 - (front ? 0.2 : 0), comb: sideComb(0.16), margin: 0.03 + rand() * 0.1, gravity: 1.05, extend: EX, cutY: -1.62 + (rand() - 0.5) * 0.08 }, rand);
      const ph = rand() * 0.6, amp = 0.075 + rand() * 0.02;
      add(frameOffset(resample(pts, 30), (t) => [Math.sin(t * 13 + ph) * amp * Math.min(1, t * 2.2), Math.cos(t * 13 + ph) * amp * 0.35 * t]), 30);
    }
  } else if (style === 'bob') {
    for (const r of sampleRoots(Math.floor(2600 * density), style, rand)) {
      const pts = grow(r, { length: 2.0, comb: sideComb(0.16), margin: 0.03 + rand() * 0.08, gravity: 1.1, extend: EX, cutY: -0.72 + r.d.z * 0.18 + (rand() - 0.5) * 0.03 }, rand);
      const rs = resample(pts, 16);
      // tuck the ends under
      for (let i = 0; i < rs.length; i++) {
        const t = i / (rs.length - 1);
        if (t > 0.75) {
          const k = (t - 0.75) / 0.25;
          const inward = new THREE.Vector3(-rs[i].x, 0, -rs[i].z - 0.1).normalize();
          rs[i].addScaledVector(inward, 0.07 * k * k);
        }
      }
      add(rs, 16);
    }
  } else if (style === 'curls') {
    for (const r of sampleRoots(Math.floor(420 * density), style, rand)) {
      const center = grow(r, { length: 1.0 + rand() * 0.55 - (r.d.z > 0.2 ? 0.35 : 0), comb: outwardComb(), lift: 0.9, margin: 0.06 + rand() * 0.16, gravity: 0.9, step: 0.04, drape: 0.4, extend: EX, curlExt: CX }, rand);
      const ph = rand() * 6.28, turns = 3.5 + rand() * 2, rad = 0.075 + rand() * 0.03;
      const coil = frameOffset(resample(center, 44), (t) => {
        const a = ph + t * turns * 6.283, rr = rad * Math.min(1, t * 4);
        return [Math.cos(a) * rr, Math.sin(a) * rr];
      });
      for (let s = 0; s < 6; s++) {
        const ja = rand() * 6.28, jr = 0.012 + rand() * 0.02;
        add(frameOffset(coil, (t) => [Math.cos(ja + t * 3) * jr, Math.sin(ja + t * 3) * jr]), 44, 0.028);
      }
    }
  } else if (style === 'fade') {
    for (const r of sampleRoots(Math.floor(4200 * density), style, rand)) {
      const top = r.d.y > 0.42;
      if (top) {
        const pts = grow(r, { length: 0.34 + rand() * 0.18, comb: () => new THREE.Vector3(0, 0.25, -0.6).normalize(), lift: 1.4, margin: 0.06 + rand() * 0.08, gravity: 0.25, step: 0.03 }, rand);
        add(frameOffset(resample(pts, 8), (t) => [Math.sin(t * 6) * 0.02 * t, 0]), 8, 0.03);
      } else {
        const k = THREE.MathUtils.smoothstep(r.d.y, -0.2, 0.42);
        const pts = grow(r, { length: 0.02 + k * 0.12, comb: () => new THREE.Vector3(0, -1, -0.4).normalize(), lift: 0.1, margin: 0.004 + k * 0.02, gravity: 1, step: 0.02 }, rand);
        if (pts.length < 2) pts.push(pts[0].clone().addScaledVector(r.d, 0.01));
        add(pts, 3, 0.022, 0.2 + rand() * 0.3);
      }
    }
  } else if (style === 'updo') {
    const bun = new THREE.Vector3(0, 0.98, -0.62);
    const axis = new THREE.Vector3(0, 0.75, -0.66).normalize();
    const center = bun.clone().addScaledVector(axis, 0.24);
    const A = new THREE.Vector3(1, 0, 0), B = new THREE.Vector3().crossVectors(axis, A).normalize();
    for (const r of sampleRoots(Math.floor(2200 * density), style, rand)) {
      const path = grow(r, { length: 3, seek: bun, comb: outwardComb(), lift: 0.05, margin: 0.015 + rand() * 0.02, step: 0.05, seekStop: 0.16 }, rand);
      const lat = (rand() - 0.5) * 2.6, rr = (0.33 + rand() * 0.04) * Math.cos(lat), ax = 0.33 * Math.sin(lat);
      const a0 = Math.atan2(path[path.length - 1].clone().sub(center).dot(B), path[path.length - 1].clone().sub(center).dot(A));
      const sweep = (1.6 + rand() * 1.4) * 6.283;
      for (let i = 1; i <= 34; i++) {
        const t = i / 34, a = a0 + sweep * t;
        const rad = rr * Math.min(1, 0.55 + t * 1.5);
        path.push(center.clone().addScaledVector(A, Math.cos(a) * rad).addScaledVector(B, Math.sin(a) * rad).addScaledVector(axis, ax * Math.min(1, t * 2)));
      }
      add(path, 48, 0.03);
    }
  } else if (style === 'braids') {
    const gather = new THREE.Vector3(0, -0.62, -1.08);
    const roots = sampleRoots(Math.floor(1800 * density), style, rand);
    roots.forEach((r, i) => {
      const path = grow(r, { length: 3.2, seek: gather, comb: outwardComb(), lift: 0.05, margin: 0.015 + rand() * 0.02, step: 0.05, seekStop: 0.1 }, rand);
      const k = i % 3, jitA = rand() * 6.28, jitR = Math.sqrt(rand()) * 0.085;
      const len = 1.6;
      for (let j = 1; j <= 34; j++) {
        const s = j / 34;
        const w = 0.15 * (1 - 0.4 * s);
        const ph = s * 6.283 * 5.5 + (k * 6.283) / 3;
        const ctr = new THREE.Vector3(Math.sin(ph) * w, gather.y - s * len, gather.z - 0.08 * s + Math.sin(2 * ph) * w * 0.45 - 0.06);
        const jr = jitR * (1 - 0.4 * s) * (s > 0.92 ? 1.8 : 1);
        ctr.x += Math.cos(jitA) * jr * 1.1; ctr.z += Math.sin(jitA) * jr * 0.7;
        collide(ctr, 0.02);
        path.push(ctr);
      }
      add(path, 44, 0.03);
    });
  }
  return strands;
}

const outFromHead = (p, o) => o.set(p.x / HEAD.rx, p.y / HEAD.ry, (p.z + 0.02) / HEAD.rz).normalize();

function capGeometry(style) {
  const g = new THREE.SphereGeometry(1, 64, 48).toNonIndexed();
  const pos = g.attributes.position;
  const keep = [];
  const d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    let ok = true;
    for (let j = 0; j < 3; j++) {
      d.fromBufferAttribute(pos, i + j);
      if (!hairMask(d, style)) { ok = false; break; }
    }
    if (ok) for (let j = 0; j < 3; j++) keep.push(pos.getX(i + j) * HEAD.rx * 1.003, pos.getY(i + j) * HEAD.ry * 1.003, pos.getZ(i + j) * HEAD.rz * 1.003 - 0.02);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  out.computeVertexNormals();
  return out;
}

function capColor(c, style) {
  const col = new THREE.Color(c.root).lerp(new THREE.Color(c.tip), 0.25);
  if (style === 'fade') col.lerp(new THREE.Color(0xcdbfb2), 0.45);
  return col;
}

// Returns a Group: hair cards + a scalp cap (+ hair tie / bun core where needed).
export function createHairGroup(style, colorKey = 'chestnut', opts = {}) {
  const ext = opts.ext || {};
  const group = new THREE.Group();
  const mat = opts.material || createHairMaterial(colorKey, opts);
  const strands = buildHairStrands(style, opts.density ?? 1, opts.seed ?? 7, ext);
  const plain = ext.extend ? buildHairStrands(style, opts.density ?? 1, opts.seed ?? 7) : null;
  const geo = buildStrandGeometry(strands, outFromHead);
  if (plain) {
    // default tip = fraction of the extended strand that the un-extended strand covers (by arc length)
    const arc = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; };
    geo.userData.ranges.forEach((r, i) => { if (plain[i]) r.defaultTip = Math.min(1, arc(plain[i].pts) / Math.max(1e-4, arc(strands[i].pts))); });
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  group.add(mesh);
  const c = HAIR_COLORS[colorKey] || HAIR_COLORS.chestnut;
  const capMat = new THREE.MeshStandardMaterial({ color: capColor(c, style), roughness: 0.85 });
  const cap = new THREE.Mesh(capGeometry(style), capMat);
  group.add(cap);
  if (style === 'updo') {
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.29, 24, 16), capMat);
    const ax = new THREE.Vector3(0, 0.75, -0.66).normalize();
    core.position.set(0, 0.98, -0.62).addScaledVector(ax, 0.24);
    group.add(core);
  }
  if (style === 'braids') {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 8, 20), new THREE.MeshStandardMaterial({ color: 0xd8b25e, roughness: 0.35, metalness: 0.6 }));
    tie.rotation.x = Math.PI / 2;
    tie.position.set(0, -0.62 - 1.6 * 0.9, -1.08 - 0.08 * 0.9 - 0.06);
    group.add(tie);
  }
  group.userData = { mat, capMat, style, colorKey };
  return group;
}

export function recolorHairGroup(group, colorKey) {
  const c = HAIR_COLORS[colorKey];
  if (!c) return;
  setHairColor(group.userData.mat, colorKey);
  group.userData.capMat.color.copy(capColor(c, group.userData.style));
  group.userData.colorKey = colorKey;
}

// ---------- rigid-part mannequin (no deformed / procedural character mesh) ----------
export function createMannequin(opts = {}) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: opts.color ?? 0xefe2d6, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35 });
  // egg-shaped head: one smooth lathe (rigid), narrower toward the chin
  const egg = [];
  for (let i = 0; i <= 40; i++) {
    const a = Math.PI * (1 - i / 40);
    const c = Math.cos(a), lower = Math.max(0, -c);
    egg.push(new THREE.Vector2(Math.max(1e-3, Math.sin(a) * (1 - 0.3 * Math.pow(lower, 1.6))), c * (c < 0 ? 1.12 : 1)));
  }
  const head = new THREE.Mesh(new THREE.LatheGeometry(egg, 56), mat);
  head.scale.set(HEAD.rx * 0.985, HEAD.ry * 0.985, HEAD.rz * 0.985);
  head.position.z = -0.02;
  g.add(head);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 18), mat);
  nose.position.set(0, -0.12, 0.93);
  nose.rotation.x = Math.PI * 0.42;
  nose.scale.set(1, 1, 0.75);
  g.add(nose);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), mat);
    ear.scale.set(0.45, 1, 0.75);
    ear.position.set(sx * 0.88, -0.1, -0.05);
    g.add(ear);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 1.2, 32), mat);
  neck.position.set(0, -1.15, -0.08);
  g.add(neck);
  const prof = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    prof.push(new THREE.Vector2(0.45 + Math.sin(t * Math.PI * 0.5) * 1.25, -1.6 - t * 0.9 + Math.pow(t, 3) * 0.2));
  }
  prof.push(new THREE.Vector2(0.0, -2.35));
  const bust = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), mat);
  bust.scale.set(1, 1, 0.55);
  bust.position.z = -0.05;
  g.add(bust);
  if (opts.stand !== false) {
    const metal = new THREE.MeshStandardMaterial({ color: 0xb89a6a, metalness: 0.85, roughness: 0.3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 16), metal);
    pole.position.y = -3.0;
    g.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.12, 40), metal);
    base.position.y = -3.7;
    g.add(base);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = !!opts.shadows; o.receiveShadow = !!opts.shadows; } });
  g.userData.skin = mat;
  return g;
}

// ---------- WebGL check ----------
export function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}
