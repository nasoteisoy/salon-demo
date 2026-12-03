import * as THREE from 'three';
import { createHairMaterial, buildStrandGeometry, rng, HAIR_COLORS } from '../shared/hair.js';

// A free-floating lock of hair: ~1500 strand cards following a twisting S-curve,
// gathered in a gold cuff at the top and fanning out to loose tips.
function buildLock(seed, count, curvePts, opts = {}) {
  const rand = rng(seed);
  const curve = new THREE.CatmullRomCurve3(curvePts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const N = 66;
  const frames = curve.computeFrenetFrames(N - 1, false);
  const spine = curve.getSpacedPoints(N - 1);
  const strands = [];
  const a0 = opts.width ?? 0.46, b0 = opts.depth ?? 0.12, twist = opts.twist ?? Math.PI * 1.6;
  for (let s = 0; s < count; s++) {
    const r = Math.sqrt(rand()), ang = rand() * Math.PI * 2;
    const end = 0.8 + rand() * 0.2;
    const fly = rand() < 0.08 ? 0.25 + rand() * 0.35 : 0;
    const flyDir = rand() * Math.PI * 2;
    const pts = [], sides = [];
    const n = Math.max(12, Math.round(N * end));
    for (let i = 0; i < n; i++) {
      const t = i / (N - 1);
      const tw = t * twist + Math.sin(t * 5 + seed) * 0.25;
      const gather = Math.min(1, 0.16 + t * 3.2);
      const fan = 1 + Math.pow(Math.max(0, t - 0.7) / 0.3, 2) * 0.9;
      const a = a0 * gather * fan, b = b0 * gather * fan;
      const ca = Math.cos(ang + tw) * a * r, sb = Math.sin(ang + tw) * b * r;
      const Nn = frames.normals[i], Bn = frames.binormals[i];
      const p = spine[i].clone().addScaledVector(Nn, ca).addScaledVector(Bn, sb);
      if (fly) {
        const k = Math.pow(Math.max(0, t - 0.55) / 0.45, 2) * fly;
        p.addScaledVector(Nn, Math.cos(flyDir) * k).addScaledVector(Bn, Math.sin(flyDir) * k);
      }
      pts.push(p);
      sides.push(Nn.clone().multiplyScalar(Math.cos(tw)).addScaledVector(Bn, Math.sin(tw)).normalize());
    }
    strands.push({ pts, sides, width: 0.024 + rand() * 0.012, rnd: rand() });
  }
  return { geo: buildStrandGeometry(strands), top: spine[0], dir: frames.tangents[0] };
}

const TONES = ['chestnut', 'honey', 'copper', 'platinum', 'rose', 'honey'];

export function start(canvas, progress) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio, 1.6);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x0c0a08, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0c0a08, 0.05);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  const mat = createHairMaterial('espresso', { wind: 0.15, flow: 0.05, light: 0xffe6c2, rim: 0xd2ad6c, ambient: 0.55 });
  mat.uniforms.uLightColor.value.multiplyScalar(1.5);
  mat.uniforms.uLightDir.value.set(0.4, 0.8, 0.9).normalize();
  const sculpt = new THREE.Group();
  const lock = buildLock(11, 1300, [[-1.3, 3.0, 0.2], [-0.2, 2.2, 0.7], [1.0, 1.2, 0.0], [0.5, 0.1, -0.7], [-0.9, -0.8, -0.1], [-0.3, -1.9, 0.7], [1.1, -2.7, 0.3], [1.7, -3.3, -0.2]]);
  const m1 = new THREE.Mesh(lock.geo, mat); m1.frustumCulled = false; sculpt.add(m1);
  const lock2 = buildLock(23, 520, [[-1.05, 3.0, 0.1], [-1.8, 1.9, -0.5], [-1.2, 0.6, -1.0], [-0.2, -0.4, -0.9], [0.2, -1.6, -0.3], [-0.4, -2.5, 0.3]], { width: 0.28, depth: 0.08, twist: -Math.PI * 1.2 });
  const m2 = new THREE.Mesh(lock2.geo, mat); m2.frustumCulled = false; sculpt.add(m2);
  // gold cuff holding the lock
  const gold = new THREE.MeshStandardMaterial({ color: 0xd2ad6c, metalness: 0.55, roughness: 0.3, emissive: 0x4a3412 });
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.32, 32, 1, true), gold);
  cuff.position.copy(lock.top);
  cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lock.dir.clone().normalize());
  gold.side = THREE.DoubleSide;
  sculpt.add(cuff);
  sculpt.position.y = -0.2;
  sculpt.scale.setScalar(0.85);
  scene.add(sculpt);
  scene.add(new THREE.HemisphereLight(0xffe9cc, 0x0c0a08, 0.6));
  const key = new THREE.PointLight(0xffd9a0, 30, 30); key.position.set(3, 4, 5); scene.add(key);
  const rimL = new THREE.PointLight(0xd2ad6c, 18, 30); rimL.position.set(-4, -2, -3); scene.add(rimL);

  // gold dust
  const rand = rng(5), dust = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) { dust[i * 3] = (rand() - 0.5) * 12; dust[i * 3 + 1] = (rand() - 0.5) * 12; dust[i * 3 + 2] = (rand() - 0.5) * 8 - 1; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const dustPts = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xd2ad6c, size: 0.03, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dustPts);

  const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color(), cD = new THREE.Color();
  function toneAt(p) {
    const f = p * (TONES.length - 1), i = Math.min(TONES.length - 2, Math.floor(f)), k = THREE.MathUtils.smoothstep(f - i, 0.25, 0.75);
    const A = HAIR_COLORS[TONES[i]], B = HAIR_COLORS[TONES[i + 1]];
    mat.uniforms.uRoot.value.copy(cA.set(A.root)).lerp(cB.set(B.root), k);
    mat.uniforms.uTip.value.copy(cC.set(A.tip)).lerp(cD.set(B.tip), k);
    mat.uniforms.uSpec.value = THREE.MathUtils.lerp(A.spec, B.spec, k);
  }

  const portrait = () => innerWidth / innerHeight < 0.8;
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // interaction: tap = shimmer + flick; horizontal drag = spin; mouse = tilt
  let spinVel = 0, pulse = -1, lastX = null, tiltX = 0, tiltY = 0;
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('input,select,button,a,label')) return;
    pulse = 0; spinVel += (e.clientX / innerWidth - 0.5) * 2.2;
    window.__lastTap = performance.now();
  });
  addEventListener('touchstart', (e) => { lastX = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchmove', (e) => { const x = e.touches[0].clientX; if (lastX != null) spinVel += (x - lastX) * 0.01; lastX = x; }, { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { tiltX = e.clientX / innerWidth - 0.5; tiltY = e.clientY / innerHeight - 0.5; } });

  let smooth = progress(), lastScroll = smooth, spin = 0, t = 0;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    t += dt;
    const p = progress();
    smooth += (p - smooth) * Math.min(1, dt * 4);
    const scrollV = Math.abs(smooth - lastScroll) / Math.max(dt, 1e-3); lastScroll = smooth;
    spin += (spinVel + 0.12) * dt; spinVel *= Math.pow(0.12, dt);
    sculpt.rotation.y = smooth * Math.PI * 2.2 + spin;
    sculpt.rotation.z = Math.sin(smooth * Math.PI * 2) * 0.25 + tiltX * 0.2;
    sculpt.rotation.x = tiltY * 0.15;
    // alternate the sculpture to the side opposite the copy
    const side = Math.cos(smooth * Math.PI * 5) * (portrait() ? 0.35 : 1.6);
    sculpt.position.x += (side - sculpt.position.x) * Math.min(1, dt * 3);
    const camZ = portrait() ? 9.5 : 8.5;
    camera.position.set(0, portrait() ? 1.6 : 0.4, camZ - Math.sin(smooth * Math.PI) * 1.6);
    camera.lookAt(0, portrait() ? 1.2 : 0, 0);
    toneAt(smooth);
    const u = mat.uniforms;
    u.uTime.value = t;
    u.uFlow.value = 0.04 + Math.min(0.12, scrollV * 0.25) + Math.min(0.1, Math.abs(spinVel) * 0.03);
    if (pulse >= 0) { pulse += dt * 0.9; u.uPulse.value = pulse; if (pulse > 1.3) { pulse = -1; u.uPulse.value = -10; } }
    dustPts.rotation.y = t * 0.02 + smooth;
    dustPts.position.y = smooth * 3;
    renderer.render(scene, camera);
  });
  window.__sculpt = { renderer, mat, sculpt };
}
