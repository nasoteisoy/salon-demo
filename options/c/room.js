import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createHairGroup, createMannequin, HEAD } from '../shared/hair.js';

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const box = (w, h, d, mat, r = 0.06) => new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat);
const cyl = (rt, rb, h, mat, seg = 24) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);

function headOnStand(style, color, density = 0.5) {
  const g = new THREE.Group();
  const bust = createMannequin({ stand: true });
  bust.add(createHairGroup(style, color, { density, wind: 0.4 }));
  bust.scale.setScalar(0.16);
  bust.position.y = 3.76 * 0.16; // base of stand sits at y=0
  g.add(bust);
  return g;
}

function chair(mat) {
  const g = new THREE.Group();
  const chrome = M(0xd9d4cf, { metalness: 0.8, roughness: 0.25 });
  const base = cyl(0.32, 0.36, 0.06, chrome, 32); base.position.y = 0.03; g.add(base);
  const pole = cyl(0.05, 0.05, 0.45, chrome); pole.position.y = 0.28; g.add(pole);
  const seat = box(0.62, 0.16, 0.6, mat, 0.07); seat.position.y = 0.56; g.add(seat);
  const back = box(0.62, 0.66, 0.14, mat, 0.07); back.position.set(0, 0.95, 0.27); back.rotation.x = -0.12; g.add(back);
  for (const sx of [-1, 1]) { const arm = box(0.1, 0.12, 0.5, mat, 0.05); arm.position.set(sx * 0.34, 0.72, 0.02); g.add(arm); }
  return g;
}

function mirrorStation(mirrorMat, frameMat, counterMat) {
  const g = new THREE.Group();
  const counter = box(1.5, 0.9, 0.5, counterMat); counter.position.set(0, 0.45, 0); g.add(counter);
  const frame = box(1.12, 1.5, 0.06, frameMat, 0.04); frame.position.set(0, 1.85, -0.2); g.add(frame);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.38), mirrorMat); glass.position.set(0, 1.85, -0.165); g.add(glass);
  const bulb = new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffe2a0, emissiveIntensity: 1.2 });
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), bulb); b.position.set(-0.36 + i * 0.24, 2.68, -0.14); g.add(b); }
  return g;
}

export function createRoom(canvas, pinsEl, onPick) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xfbe6e3);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 80);

  scene.add(new THREE.HemisphereLight(0xfff7f0, 0xd9b9b0, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.2);
  sun.position.set(4, 9, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  // room shell: floor + three low walls (cut-away diorama)
  const W = 8, D = 10, H = 3.1;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M(0xe9cdb4, { roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  for (let i = -3; i <= 3; i++) { const plank = new THREE.Mesh(new THREE.PlaneGeometry(0.02, D), M(0xd9b99c)); plank.rotation.x = -Math.PI / 2; plank.position.set(i * 1.0, 0.002, 0); scene.add(plank); }
  const wallMat = M(0xf7d9d6, { roughness: 0.95 }), wallMat2 = M(0xf3e6d8, { roughness: 0.95 });
  const back = box(W, H, 0.2, wallMat2, 0.02); back.position.set(0, H / 2, -D / 2 - 0.1); back.receiveShadow = true; scene.add(back);
  for (const sx of [-1, 1]) { const w = box(0.2, H, D, wallMat, 0.02); w.position.set(sx * (W / 2 + 0.1), H / 2, 0); w.receiveShadow = true; scene.add(w); }
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), M(0xbfe3d0, { roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, 0.4); rug.receiveShadow = true; scene.add(rug);
  const rugRing = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.45, 48), M(0xffffff, { roughness: 1 })); rugRing.rotation.x = -Math.PI / 2; rugRing.position.set(0, 0.006, 0.4); scene.add(rugRing);

  const mirrorMat = M(0xdfeaf0, { roughness: 0.08, metalness: 0.2, emissive: 0x9fb7c4, emissiveIntensity: 0.18 });
  const gold = M(0xd8b06a, { metalness: 0.6, roughness: 0.3 });
  const counter = M(0xffffff, { roughness: 0.5 });
  const leather = [M(0xf2a7b4, { roughness: 0.55 }), M(0x9fd3c0, { roughness: 0.55 }), M(0xffd98a, { roughness: 0.55 })];

  const hotspots = [];
  const anchors = {};
  function addHot(id, group, anchor, center, dir) {
    group.traverse((o) => { if (o.isMesh) { o.userData.hot = id; o.castShadow = true; o.receiveShadow = true; } });
    group.traverse((o) => { if (o.material && o.material.isShaderMaterial) o.castShadow = false; });
    hotspots.push(group); anchors[id] = { anchor, center, dir: dir.normalize() };
    scene.add(group);
  }

  // left wall: Cut (bob) + Updo stations, facing the wall
  const side = (x, z, style, color, id, chairMat) => {
    const g = new THREE.Group();
    const st = mirrorStation(mirrorMat, gold, counter);
    st.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    st.position.set(x < 0 ? -W / 2 + 0.28 : W / 2 - 0.28, 0, z);
    g.add(st);
    const head = headOnStand(style, color, 0.5);
    head.position.set(x < 0 ? -W / 2 + 0.38 : W / 2 - 0.38, 0.9, z + 0.42);
    head.rotation.y = x < 0 ? Math.PI / 2.6 : -Math.PI / 2.6;
    g.add(head);
    const ch = chair(chairMat);
    ch.position.set(x < 0 ? -W / 2 + 1.25 : W / 2 - 1.25, 0, z);
    ch.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(ch);
    addHot(id, g, new THREE.Vector3(x < 0 ? -W / 2 + 0.6 : W / 2 - 0.6, 2.95, z), new THREE.Vector3(x < 0 ? -W / 2 + 0.7 : W / 2 - 0.7, 1.35, z + 0.15), new THREE.Vector3(x < 0 ? 1 : -1, 0, 0.45));
  };
  side(-1, -2.6, 'bob', 'espresso', 'cut', leather[0]);
  side(-1, 0.9, 'updo', 'honey', 'updo', leather[2]);
  side(1, -2.6, 'waves', 'chestnut', 'blow', leather[1]);

  // right wall front: wash basin + reclined chair
  {
    const g = new THREE.Group();
    const ped = cyl(0.18, 0.24, 0.8, counter); ped.position.set(W / 2 - 0.5, 0.4, 1.0); g.add(ped);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(0x3b2a2f, { roughness: 0.3, side: THREE.DoubleSide }));
    bowl.position.set(W / 2 - 0.5, 1.12, 1.0); g.add(bowl);
    const tap = cyl(0.03, 0.03, 0.35, gold); tap.position.set(W / 2 - 0.25, 1.3, 1.0); g.add(tap);
    const ch = chair(leather[1]); ch.position.set(W / 2 - 1.35, 0, 1.0); ch.rotation.y = Math.PI / 2; ch.children[3].rotation.x = -0.6; g.add(ch);
    for (let i = 0; i < 3; i++) { const t = box(0.5, 0.12, 0.34, M([0xffffff, 0xf4b8c1, 0xbfe3d0][i]), 0.05); t.position.set(W / 2 - 0.35, 0.06 + i * 0.12, 2.4); g.add(t); }
    addHot('wash', g, new THREE.Vector3(W / 2 - 0.8, 2.1, 1.0), new THREE.Vector3(W / 2 - 0.9, 0.95, 1.3), new THREE.Vector3(-1, 0, 0.55));
  }

  // back wall: color bar shelves + curls head
  {
    const g = new THREE.Group();
    const table = box(2.4, 0.9, 0.7, counter); table.position.set(0, 0.45, -D / 2 + 0.45); g.add(table);
    const bottleCols = [0xd9687c, 0xc8582a, 0xffd98a, 0x7a4426, 0x9fd3c0, 0x8e6bb8, 0xe7a2b0, 0x3a2417];
    for (let row = 0; row < 2; row++) {
      const shelf = box(2.6, 0.06, 0.32, gold, 0.02); shelf.position.set(0, 1.75 + row * 0.6, -D / 2 + 0.17); g.add(shelf);
      for (let i = 0; i < 8; i++) {
        const c = bottleCols[(i + row * 3) % bottleCols.length];
        const b = cyl(0.07, 0.08, 0.32, M(c, { roughness: 0.35 }), 14); b.position.set(-1.05 + i * 0.3, 1.94 + row * 0.6, -D / 2 + 0.17); g.add(b);
        const cap = cyl(0.04, 0.04, 0.07, M(0xffffff), 10); cap.position.set(b.position.x, b.position.y + 0.19, b.position.z); g.add(cap);
      }
    }
    const head = headOnStand('curls', 'copper', 0.55); head.position.set(0.55, 0.9, -D / 2 + 0.5); head.rotation.y = -0.35; g.add(head);
    for (let i = 0; i < 3; i++) { const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.1, 18), M([0xc8582a, 0x8e6bb8, 0xffd98a][i])); bowl.position.set(-0.8 + i * 0.3, 0.95, -D / 2 + 0.5); g.add(bowl); }
    addHot('color', g, new THREE.Vector3(0, 3.0, -D / 2 + 0.4), new THREE.Vector3(0, 1.55, -D / 2 + 0.5), new THREE.Vector3(0.15, 0, 1));
  }

  // plants
  const leaf = M(0x6fae7f, { roughness: 0.8 }), pot = M(0xffffff, { roughness: 0.5 });
  for (const [x, z] of [[-W / 2 + 0.45, 3.9], [W / 2 - 0.45, -D / 2 + 0.45], [-W / 2 + 0.45, -D / 2 + 0.45]]) {
    const p = cyl(0.25, 0.2, 0.45, pot); p.position.set(x, 0.225, z); p.castShadow = true; scene.add(p);
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), leaf); l.scale.set(0.55, 1.4, 0.3); l.position.set(x + Math.cos(i) * 0.12, 0.85 + (i % 3) * 0.12, z + Math.sin(i) * 0.12); l.rotation.set(Math.cos(i * 2) * 0.5, i, Math.sin(i) * 0.5); l.castShadow = true; scene.add(l); }
  }

  // stylist: stylized figure from rigid parts (no deformed character mesh)
  const stylist = new THREE.Group();
  {
    const skin = M(0xc99577, { roughness: 0.6 }), dress = M(0x7f9a8a, { roughness: 0.75 }), apron = M(0xf7efe6, { roughness: 0.8 }), shoe = M(0x3b2a2f);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.6, 6, 12), skin); leg.position.set(sx * 0.1, 0.42, 0); stylist.add(leg);
      const sh = box(0.13, 0.08, 0.24, shoe, 0.03); sh.position.set(sx * 0.1, 0.04, 0.04); stylist.add(sh);
    }
    const body = cyl(0.2, 0.33, 0.78, dress, 28); body.position.y = 1.08; stylist.add(body);
    const ap = box(0.36, 0.5, 0.04, apron, 0.02); ap.position.set(0, 0.98, 0.25); ap.rotation.x = -0.12; stylist.add(ap);
    const pocket = box(0.2, 0.1, 0.02, M(0xd9687c), 0.01); pocket.position.set(0, 0.95, 0.28); pocket.rotation.x = -0.12; stylist.add(pocket);
    const neck = cyl(0.05, 0.06, 0.12, skin); neck.position.y = 1.52; stylist.add(neck);
    const armL = new THREE.Group(), armR = new THREE.Group();
    for (const [arm, sx] of [[armL, -1], [armR, 1]]) {
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.5, 6, 10), dress); a.position.y = -0.27; arm.add(a);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), skin); hand.position.y = -0.58; arm.add(hand);
      arm.position.set(sx * 0.25, 1.44, 0); arm.rotation.z = sx * 0.12; stylist.add(arm);
    }
    const comb = box(0.02, 0.2, 0.05, M(0xd9687c), 0.01); comb.position.set(0, -0.66, 0.03); armR.add(comb);
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skin);
    const hs = 0.16;
    head.scale.set(HEAD.rx * hs, HEAD.ry * hs, HEAD.rz * hs); head.position.y = 1.76; stylist.add(head);
    const hair = createHairGroup('updo', 'espresso', { density: 0.4, wind: 0.3 });
    hair.scale.setScalar(hs); hair.position.y = 1.76; stylist.add(hair);
    stylist.position.set(0.2, 0, 0.3);
    stylist.rotation.y = -0.25;
    stylist.userData.armR = armR;
  }
  addHot('stylist', stylist, new THREE.Vector3(0.2, 2.25, 0.3), new THREE.Vector3(0.2, 1.2, 0.3), new THREE.Vector3(0.25, 0, 1));

  // camera + controls (horizontal look-around only, so vertical swipes still scroll the page)
  const home = { pos: new THREE.Vector3(0, 8.4, 9.2), target: new THREE.Vector3(0, 0.4, -0.2) };
  camera.position.copy(home.pos);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(home.target);
  controls.enablePan = false; controls.enableZoom = false; controls.enableDamping = true;
  const polar = new THREE.Spherical().setFromVector3(home.pos.clone().sub(home.target)).phi;
  controls.minPolarAngle = controls.maxPolarAngle = polar;
  controls.minAzimuthAngle = -0.55; controls.maxAzimuthAngle = 0.55;
  controls.rotateSpeed = 0.6;

  let focus = null; const tPos = new THREE.Vector3(), tTarget = new THREE.Vector3();
  function focusOn(id) {
    focus = id;
    if (id && anchors[id]) {
      const a = anchors[id];
      const dist = id === 'stylist' ? 2.6 : 2.9;
      tPos.copy(a.center).addScaledVector(a.dir, dist).add(new THREE.Vector3(0, 0.55, 0));
      tTarget.copy(a.center).add(new THREE.Vector3(0, -0.85, 0));
      controls.enabled = false;
      if (id === 'stylist') { waveT = 0; }
    } else {
      tPos.copy(home.pos); tTarget.copy(home.target);
      returning = true;
    }
  }
  let returning = false;

  // tap to pick
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t; down = null;
    if (moved > 8 || dt > 500) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hotspots, true).find((h) => h.object.userData.hot);
    if (hit) onPick(hit.object.userData.hot);
  });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.75 ? 52 : 40;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();

  const pinEls = {}; pinsEl.querySelectorAll('.pin').forEach((p) => { pinEls[p.dataset.id] = p; });
  const v = new THREE.Vector3();
  const hairMats = []; scene.traverse((o) => { if (o.material && o.material.isShaderMaterial) hairMats.push(o.material); });
  let visible = true; new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(canvas);
  let t = 0, waveT = -1; const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible) return;
    t += dt;
    if (focus || returning) {
      const k = 1 - Math.pow(0.02, dt);
      camera.position.lerp(tPos, k); controls.target.lerp(tTarget, k);
      camera.lookAt(controls.target);
      if (returning && camera.position.distanceTo(tPos) < 0.05) { returning = false; controls.enabled = true; }
    } else controls.update();
    stylist.position.y = Math.abs(Math.sin(t * 2)) * 0.015;
    stylist.rotation.y = -0.25 + Math.sin(t * 0.6) * 0.12;
    const arm = stylist.userData.armR;
    if (waveT >= 0) { waveT += dt; arm.rotation.z = -2.4 + Math.sin(waveT * 12) * 0.35; arm.rotation.x = 0; if (waveT > 1.6) waveT = -1; }
    else { arm.rotation.z += (0.12 - arm.rotation.z) * 0.1; arm.rotation.x = -0.5 + Math.sin(t * 3) * 0.15; }
    for (const m of hairMats) m.uniforms.uTime.value = t;
    renderer.render(scene, camera);
    // pins
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const id in anchors) {
      const el = pinEls[id]; if (!el) continue;
      v.copy(anchors[id].anchor).project(camera);
      const off = v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1;
      el.style.visibility = off ? 'hidden' : 'visible';
      const px = Math.min(w - 46, Math.max(46, ((v.x + 1) / 2) * w)), py = Math.max(40, ((1 - v.y) / 2) * h);
      el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
    }
  });
  window.__room = { renderer, camera, scene };
  return { focus: focusOn };
}
