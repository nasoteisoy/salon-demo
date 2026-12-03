// Caps & cape for option D (camera try-on). Geometry is in "head units"
// (the shared hair head: rx 0.9, ry 1.08, rz 1.0, centred at the origin).
import * as THREE from 'three';
import { HEAD } from '../shared/hair.js';

const C = new THREE.Vector3(0, 0, -0.02); // skull centre used by the hair collision

function canvasTex(size, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function noise(ctx, s, n, alpha) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(Math.random() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
  }
}

// pleated non-woven bouffant: vertical accordion ridges
function pleatTexture() {
  return canvasTex(256, (ctx, s) => {
    for (let x = 0; x < s; x++) {
      const k = 0.5 + 0.5 * Math.sin((x / s) * Math.PI * 2 * 16);
      const v = Math.round(200 + 55 * k);
      ctx.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
      ctx.fillRect(x, 0, 1, s);
    }
    noise(ctx, s, 2500, 0.06);
  }, [3, 1]);
}

// quilted diamond stitching for the thermal cap
function quiltTexture() {
  return canvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#d9c3a5';
    ctx.fillRect(0, 0, s, s);
    const n = 4, step = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const cx = x * step + step / 2, cy = y * step + step / 2;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, step * 0.7);
      g.addColorStop(0, '#f4e6cf'); g.addColorStop(1, '#c9ad8b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(cx, cy - step / 2); ctx.lineTo(cx + step / 2, cy); ctx.lineTo(cx, cy + step / 2); ctx.lineTo(cx - step / 2, cy); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(120,90,60,.55)'; ctx.lineWidth = 1.5;
    for (let i = -n; i <= n * 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step + s, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step - s, s); ctx.stroke();
    }
    noise(ctx, s, 1500, 0.05);
  }, [3, 2]);
}

function foilTexture() {
  return canvasTex(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#f3f1ee'); g.addColorStop(0.35, '#c9ccd1'); g.addColorStop(0.6, '#eceae6'); g.addColorStop(1, '#b9bcc2');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(90,90,100,.18)';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      let x = Math.random() * s, y = Math.random() * s;
      ctx.moveTo(x, y);
      for (let j = 0; j < 4; j++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
}

// satin: soft sheen stripes
function satinTexture(base, hi) {
  return canvasTex(256, (ctx, s) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 6; i++) {
      const x = (i / 6) * s + s / 12;
      const g = ctx.createLinearGradient(x - s / 10, 0, x + s / 10, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, hi); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }
  }, [2, 1]);
}

// Cap surface: skull ellipsoid scaled by k, only the part above a hairline boundary.
// boundary(theta) gives the polar angle phi (from +Y) of the cap edge.
function capSurface(k, boundary, segU = 72, segV = 28, puff = 0) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= segV; j++) {
    const tv = j / segV;
    for (let i = 0; i <= segU; i++) {
      const th = (i / segU) * Math.PI * 2; // 0 = +Z (front)
      const phi = boundary(th) * tv;
      const kk = k * (1 + puff * Math.sin(tv * Math.PI) );
      const x = Math.sin(phi) * Math.sin(th), y = Math.cos(phi), z = Math.sin(phi) * Math.cos(th);
      pos.push(C.x + x * HEAD.rx * kk, C.y + y * HEAD.ry * kk, C.z + z * HEAD.rz * kk);
      uv.push(i / segU, 1 - tv);
    }
  }
  for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
    const a = j * (segU + 1) + i, b = a + segU + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Cap edge in polar angle from +Y. Front hairline ~ phi 62°, sides over ears ~100°, back nape ~135°.
function edgePhi(front, side, back) {
  return (th) => {
    const f = Math.cos(th); // 1 front, -1 back
    return f >= 0 ? THREE.MathUtils.lerp(side, front, f) : THREE.MathUtils.lerp(side, back, -f);
  };
}
const D2R = Math.PI / 180;

function rimTube(k, boundary, radius, mat) {
  const pts = [];
  for (let i = 0; i <= 96; i++) {
    const th = (i / 96) * Math.PI * 2, phi = boundary(th);
    const x = Math.sin(phi) * Math.sin(th), y = Math.cos(phi), z = Math.sin(phi) * Math.cos(th);
    pts.push(new THREE.Vector3(C.x + x * HEAD.rx * k, C.y + y * HEAD.ry * k, C.z + z * HEAD.rz * k));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 128, radius, 8, true), mat);
}

export function createBouffantCap() {
  const g = new THREE.Group();
  const b = edgePhi(66 * D2R, 104 * D2R, 140 * D2R);
  const tex = pleatTexture();
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex, color: 0xf2f7fb, transparent: true, opacity: 0.5, roughness: 0.55, side: THREE.DoubleSide,
    depthWrite: false, sheen: 0.6, sheenColor: new THREE.Color(0xffffff),
  });
  const shell = new THREE.Mesh(capSurface(1.2, b, 96, 30, 0.03), mat);
  shell.renderOrder = 3;
  g.add(shell);
  const rim = rimTube(1.2, b, 0.035, new THREE.MeshStandardMaterial({ color: 0xe8eef3, roughness: 0.7, transparent: true, opacity: 0.85 }));
  rim.renderOrder = 3;
  g.add(rim);
  g.userData.label = 'Bouffant cap';
  return g;
}

export function createThermalCap() {
  const g = new THREE.Group();
  const b = edgePhi(70 * D2R, 108 * D2R, 142 * D2R);
  // padded quilted outer shell with a foil-like lining showing at the rim
  const outer = new THREE.MeshPhysicalMaterial({
    map: quiltTexture(), color: 0xffffff, roughness: 0.55, sheen: 1.0, sheenRoughness: 0.4,
    sheenColor: new THREE.Color(0xfff1dc), clearcoat: 0.35, clearcoatRoughness: 0.35, side: THREE.DoubleSide,
  });
  const shell = new THREE.Mesh(capSurface(1.3, b, 80, 30, 0.02), outer);
  g.add(shell);
  const inner = new THREE.Mesh(capSurface(1.285, b, 80, 30, 0.02), new THREE.MeshStandardMaterial({ map: foilTexture(), metalness: 0.9, roughness: 0.28, side: THREE.BackSide }));
  g.add(inner);
  const rim = rimTube(1.3, b, 0.07, new THREE.MeshStandardMaterial({ color: 0xb9bcc2, metalness: 0.85, roughness: 0.3 }));
  g.add(rim);
  // cord + plug at the back (heated cap)
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.6 });
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.1, -0.55, -1.25), new THREE.Vector3(0.25, -1.2, -1.35), new THREE.Vector3(0.05, -1.9, -1.1)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.025, 6, false), cordMat));
  g.userData.label = 'Thermal heat cap';
  return g;
}

// Styling cape: collar fastened under the chin, cloth draping over the shoulders.
// Built in head units; the shoulder line is around y = -2.1 in the shared bust.
export function createStylingCape() {
  const g = new THREE.Group();
  const NU = 96, NV = 26;
  const pos = [], uv = [], idx = [];
  const collarY = -1.08, collarR = 0.62;
  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    for (let i = 0; i <= NU; i++) {
      const th = (i / NU) * Math.PI * 2; // 0 front (+Z)
      const sx = Math.sin(th), cz = Math.cos(th);
      const front = Math.max(0, cz);
      // radius grows from collar to a wide hem over the shoulders
      const rx = THREE.MathUtils.lerp(collarR, 2.35, Math.pow(v, 0.85));
      const rz = THREE.MathUtils.lerp(collarR * 0.95, 1.45, Math.pow(v, 0.85));
      // front opening: split the cape at the front so the neck shows
      let y = THREE.MathUtils.lerp(collarY, -2.95, Math.pow(v, 1.1));
      // drape folds
      const fold = Math.sin(th * 9 + v * 2.0) * 0.06 * v + Math.sin(th * 5 - v * 3) * 0.04 * v;
      // front panels fall a little lower and angle apart
      const open = front > 0.86 ? (front - 0.86) / 0.14 : 0;
      y -= open * v * 0.25;
      pos.push(sx * (rx + fold), y, cz * (rz + fold) - 0.05 + open * 0.05);
      uv.push(i / NU, 1 - v);
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + NU + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const outer = new THREE.MeshPhysicalMaterial({
    map: satinTexture('#1d1b1f', 'rgba(255,255,255,0.10)'), color: 0xffffff, roughness: 0.38, sheen: 1, sheenRoughness: 0.3,
    sheenColor: new THREE.Color(0x8d8a95), side: THREE.FrontSide,
  });
  const m = new THREE.Mesh(geo, outer);
  g.add(m);
  const lining = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
    map: satinTexture('#b8647a', 'rgba(255,220,230,0.35)'), roughness: 0.3, sheen: 1, sheenColor: new THREE.Color(0xffd6e0), side: THREE.BackSide,
  }));
  g.add(lining);
  // collar band with a snap at the front
  const collar = new THREE.Mesh(new THREE.TorusGeometry(collarR + 0.02, 0.06, 10, 64), new THREE.MeshStandardMaterial({ color: 0x151316, roughness: 0.5 }));
  collar.rotation.x = Math.PI / 2; collar.position.set(0, collarY, -0.05);
  collar.scale.set(1, 0.95, 1);
  g.add(collar);
  const snap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: 0xd8b06a, metalness: 0.8, roughness: 0.3 }));
  snap.position.set(0, collarY, collarR - 0.02);
  g.add(snap);
  g.userData.label = 'Styling cape';
  return g;
}

// Depth-only occluder: the visitor's face/skull hides hair behind it.
export function createFaceOccluder() {
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const g = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mat);
  skull.scale.set(HEAD.rx * 0.97, HEAD.ry * 0.97, HEAD.rz * 0.97);
  skull.position.copy(C);
  skull.renderOrder = -1;
  g.add(skull);
  // face front (jaw) — a slightly forward ellipsoid covering the face area
  const face = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat);
  face.scale.set(0.66, 0.66, 0.72);
  face.position.set(0, -0.4, 0.2);
  face.renderOrder = -1;
  g.add(face);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 1.1, 24), mat);
  neck.position.set(0, -1.2, -0.08);
  neck.renderOrder = -1;
  g.add(neck);
  return g;
}
