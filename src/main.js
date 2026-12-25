import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createButterflyParticleGeometry } from './geometry/butterflySampler.js';
import vertexShader from './shaders/particles.vert.glsl?raw';
import fragmentShader from './shaders/particles.frag.glsl?raw';
import './style.css';

// Color palettes for iridescent wings, sculpted ring, luminous edges, and body
const PALETTES = {
  morpho: {
    primary: new THREE.Color('#22d3ee'),
    secondary: new THREE.Color('#6366f1'),
    accent: new THREE.Color('#e0f7ff'),
    body: new THREE.Color('#93c5fd'),
    dot: '#38e8ff',
  },
  monarch: {
    primary: new THREE.Color('#ff8c32'),
    secondary: new THREE.Color('#e11d48'),
    accent: new THREE.Color('#fff1c1'),
    body: new THREE.Color('#fca5a5'),
    dot: '#ff9f43',
  },
  aurora: {
    primary: new THREE.Color('#34d399'),
    secondary: new THREE.Color('#a855f7'),
    accent: new THREE.Color('#d9f99d'),
    body: new THREE.Color('#a7f3d0'),
    dot: '#7bf1a8',
  },
  gold: {
    primary: new THREE.Color('#fbbf24'),
    secondary: new THREE.Color('#f472b6'),
    accent: new THREE.Color('#fef9c3'),
    body: new THREE.Color('#fde68a'),
    dot: '#ffe29f',
  },
};

function selectAdaptiveParticleCount() {
  const isSmallScreen = window.innerWidth < 768;
  const cores = navigator.hardwareConcurrency || 4;
  if (isSmallScreen || cores <= 4) return 28000;
  if (cores >= 8) return 54000;
  return 42000;
}

const canvas = document.getElementById('scene');
const perfFpsEl = document.getElementById('perf-fps');
const perfCountEl = document.getElementById('perf-count');
const sliderEl = document.getElementById('morph-slider');
const stateButtons = Array.from(document.querySelectorAll('[data-state]'));
const swatchButtons = Array.from(document.querySelectorAll('[data-palette]'));
const replayBtn = document.getElementById('btn-replay');

// High-performance renderer: MSAA off (soft additive shader particles don't need it)
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: true,
  powerPreference: 'high-performance',
});
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  60
);
camera.position.set(0, 0.35, 7.6);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 3.2;
controls.maxDistance = 15.0;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.38;

// Build single GPU particle system
const particleCount = selectAdaptiveParticleCount();
if (perfCountEl) {
  perfCountEl.textContent = `${Math.round(particleCount / 1000)}k GPU pts`;
}

const geometry = createButterflyParticleGeometry(particleCount);
const initialPalette = PALETTES.morpho;

const uniforms = {
  uTime: { value: 0 },
  uAssemble: { value: 0 },
  uRingMorph: { value: 0 },
  uPixelRatio: { value: pixelRatio },
  uBaseSize: { value: window.innerWidth < 768 ? 1.25 : 1.15 },
  uFlapSpeed: { value: 2.85 },
  uFlapAmp: { value: 0.68 },
  uMouse3D: { value: new THREE.Vector3(999, 999, 999) },
  uMouseActive: { value: 0 },
  uColorPrimary: { value: initialPalette.primary.clone() },
  uColorSecondary: { value: initialPalette.secondary.clone() },
  uColorAccent: { value: initialPalette.accent.clone() },
  uColorBody: { value: initialPalette.body.clone() },
};

const material = new THREE.ShaderMaterial({
  vertexShader,
  fragmentShader,
  uniforms,
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: THREE.AdditiveBlending,
});

const particles = new THREE.Points(geometry, material);
particles.rotation.x = -0.14;
scene.add(particles);

// --- Animation & Automatic Sequence State ---
// Auto sequence on load & Replay:
//   1. Nebula -> Butterfly (~3.6s)
//   2. Hold Butterfly flapping (~3.2s)
//   3. Butterfly -> Sculpted 3D Ring (~3.2s)
const BUTTERFLY_HOLD_SECONDS = 3.2;

const state = {
  assembleCurrent: 0,
  assembleTarget: 1,
  ringCurrent: 0,
  ringTarget: 0,
  autoSequence: true,
  butterflyHoldElapsed: 0,
  manualScrub: false,
  targetPalette: initialPalette,
};

function setActiveStateButton(name) {
  stateButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.state === name);
  });
}

function transitionTo(mode) {
  state.manualScrub = false;
  state.autoSequence = false;
  state.butterflyHoldElapsed = 0;

  if (mode === 'butterfly') {
    state.assembleTarget = 1;
    state.ringTarget = 0;
  } else if (mode === 'ring') {
    state.assembleTarget = 1;
    state.ringTarget = 1;
  } else if (mode === 'scatter') {
    state.assembleTarget = 0;
    state.ringTarget = 0;
  }
  setActiveStateButton(mode);
}

function replaySequence() {
  state.manualScrub = false;
  state.autoSequence = true;
  state.butterflyHoldElapsed = 0;
  state.assembleCurrent = 0;
  state.assembleTarget = 1;
  state.ringCurrent = 0;
  state.ringTarget = 0;
  uniforms.uAssemble.value = 0;
  uniforms.uRingMorph.value = 0;
  setActiveStateButton('butterfly');
}

// UI event bindings
stateButtons.forEach((btn) => {
  btn.addEventListener('click', () => transitionTo(btn.dataset.state));
});

replayBtn?.addEventListener('click', replaySequence);

// Single Form slider scrubs the complete journey:
//   0.00 -> 0.50 : Dispersed Nebula -> Butterfly
//   0.50 -> 1.00 : Butterfly -> 3D Ring
sliderEl?.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  state.manualScrub = true;
  state.autoSequence = false;

  const assembleVal = Math.min(1, val * 2);
  const ringVal = Math.max(0, (val - 0.5) * 2);

  state.assembleCurrent = assembleVal;
  state.assembleTarget = assembleVal;
  state.ringCurrent = ringVal;
  state.ringTarget = ringVal;

  uniforms.uAssemble.value = assembleVal;
  uniforms.uRingMorph.value = ringVal;

  if (val < 0.25) setActiveStateButton('scatter');
  else if (val < 0.75) setActiveStateButton('butterfly');
  else setActiveStateButton('ring');
});

swatchButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.palette;
    const pal = PALETTES[key];
    if (!pal) return;
    state.targetPalette = pal;
    document.documentElement.style.setProperty('--accent', pal.dot);
    swatchButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT') {
    e.preventDefault();
    replaySequence();
  }
});

// --- 3D Pointer Interaction ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const interactPlane = new THREE.Plane();
const planeNormal = new THREE.Vector3();
const hitWorld = new THREE.Vector3();
const hitLocal = new THREE.Vector3();
let pointerInside = false;
let lastPointerMove = 0;

function updatePointer(clientX, clientY) {
  pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
  pointerInside = true;
  lastPointerMove = performance.now();
}

window.addEventListener('pointermove', (e) => {
  updatePointer(e.clientX, e.clientY);
});

window.addEventListener('pointerleave', () => {
  pointerInside = false;
});

// --- Resize Handling ---
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, 2);

  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  uniforms.uPixelRatio.value = pr;
  uniforms.uBaseSize.value = w < 768 ? 1.25 : 1.15;
});

// --- Visibility-Aware Optimized Render Loop ---
let isHidden = document.hidden;
document.addEventListener('visibilitychange', () => {
  isHidden = document.hidden;
  if (!isHidden) {
    lastTime = performance.now();
  }
});

let lastTime = performance.now();
let fpsFrames = 0;
let fpsLastSample = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  if (isHidden) return;

  const dt = Math.min((now - lastTime) * 0.001, 0.05);
  lastTime = now;

  uniforms.uTime.value += dt;

  if (!state.manualScrub) {
    // 1. Ease nebula <-> assembled shape
    const assembleRate = state.assembleTarget > state.assembleCurrent ? 1.1 : 1.65;
    state.assembleCurrent +=
      (state.assembleTarget - state.assembleCurrent) * (1 - Math.exp(-assembleRate * dt));
    if (Math.abs(state.assembleTarget - state.assembleCurrent) < 0.0008) {
      state.assembleCurrent = state.assembleTarget;
    }
    uniforms.uAssemble.value = state.assembleCurrent;

    // 2. Auto-advance from Butterfly -> Ring after a brief showcase hold
    if (state.autoSequence && state.assembleCurrent >= 0.985 && state.ringTarget < 0.5) {
      state.butterflyHoldElapsed += dt;
      if (state.butterflyHoldElapsed >= BUTTERFLY_HOLD_SECONDS) {
        state.ringTarget = 1;
        state.autoSequence = false;
        setActiveStateButton('ring');
      }
    }

    // 3. Ease butterfly <-> sculpted 3D ring
    const ringRate = 1.05;
    state.ringCurrent +=
      (state.ringTarget - state.ringCurrent) * (1 - Math.exp(-ringRate * dt));
    if (Math.abs(state.ringTarget - state.ringCurrent) < 0.0008) {
      state.ringCurrent = state.ringTarget;
    }
    uniforms.uRingMorph.value = state.ringCurrent;

    if (sliderEl) {
      const combinedProgress = state.assembleCurrent * 0.5 + state.ringCurrent * 0.5;
      sliderEl.value = combinedProgress.toFixed(3);
    }
  }

  // Smoothly interpolate active color palette
  const colorLerp = 1 - Math.exp(-4.5 * dt);
  uniforms.uColorPrimary.value.lerp(state.targetPalette.primary, colorLerp);
  uniforms.uColorSecondary.value.lerp(state.targetPalette.secondary, colorLerp);
  uniforms.uColorAccent.value.lerp(state.targetPalette.accent, colorLerp);
  uniforms.uColorBody.value.lerp(state.targetPalette.body, colorLerp);

  // Update 3D pointer repulsion in particle-local coordinates
  const pointerFresh = pointerInside && now - lastPointerMove < 1800;
  const targetActive = pointerFresh ? 1 : 0;
  uniforms.uMouseActive.value +=
    (targetActive - uniforms.uMouseActive.value) * (1 - Math.exp(-7.0 * dt));

  if (uniforms.uMouseActive.value > 0.01) {
    camera.getWorldDirection(planeNormal).negate();
    interactPlane.setFromNormalAndCoplanarPoint(planeNormal, particles.position);
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(interactPlane, hitWorld)) {
      hitLocal.copy(hitWorld);
      particles.worldToLocal(hitLocal);
      uniforms.uMouse3D.value.lerp(hitLocal, 1 - Math.exp(-16.0 * dt));
    }
  }

  controls.update();
  renderer.render(scene, camera);

  fpsFrames++;
  if (now - fpsLastSample >= 500) {
    const fps = Math.round((fpsFrames * 1000) / (now - fpsLastSample));
    if (perfFpsEl) perfFpsEl.textContent = `${fps} FPS`;
    fpsFrames = 0;
    fpsLastSample = now;
  }
}

requestAnimationFrame(animate);
