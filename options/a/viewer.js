import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createHairGroup, recolorHairGroup, createMannequin } from '../shared/hair.js';

export function createViewer(canvas, hint) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(2.2, 0.6, 7.4);
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0x8c7a6c, 1.25));
  const key = new THREE.DirectionalLight(0xfff1e2, 2.4); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd2b8, 1.4); rim.position.set(-4, 2, -4); scene.add(rim);

  const bust = createMannequin({ stand: false });
  const rig = new THREE.Group();
  rig.add(bust);
  rig.position.y = 0.55;
  scene.add(rig);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -0.15, 0);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 4.2; controls.maxDistance = 10;
  controls.minPolarAngle = 0.95; controls.maxPolarAngle = 1.95;
  controls.autoRotate = true; controls.autoRotateSpeed = 1.2;
  controls.rotateSpeed = 0.9;
  const stopAuto = () => { controls.autoRotate = false; hint && hint.classList.add('gone'); };
  controls.addEventListener('start', stopAuto);

  const cache = {};
  let current = null, pulse = -1;
  function show(style, color) {
    if (!cache[style]) cache[style] = createHairGroup(style, color);
    const g = cache[style];
    if (g.userData.colorKey !== color) recolorHairGroup(g, color);
    if (current !== g) {
      if (current) rig.remove(current);
      rig.add(g); current = g;
      g.scale.setScalar(0.94);
    }
    pulse = 0;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 34 : 28;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let visible = true;
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(canvas);
  const clock = new THREE.Clock();
  let t = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visible) return;
    t += dt;
    controls.update();
    if (current) {
      const u = current.userData.mat.uniforms;
      u.uTime.value = t;
      if (pulse >= 0) { pulse += dt * 1.3; u.uPulse.value = pulse; if (pulse > 1.4) { pulse = -1; u.uPulse.value = -10; } }
      current.scale.lerp(new THREE.Vector3(1, 1, 1), 0.15);
    }
    renderer.render(scene, camera);
  });
  window.__viewer = { renderer, camera, controls, scene };
  return { show };
}
