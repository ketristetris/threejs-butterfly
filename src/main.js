import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createButterflyParticleGeometry } from './geometry/butterflySampler.js';
import { createDebugPanel } from './debug/debugPanel.js';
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
  if (isSmallScreen || cores <= 4) return 25000;
  if (cores >= 8) return 54000;
  return 40000;
}

const canvas = document.getElementById('scene');
const perfFpsEl = document.getElementById('perf-fps');
const perfCountEl = document.getElementById('perf-count');
const sliderEl = document.getElementById('morph-slider');
const stateButtons = Array.from(document.querySelectorAll('[data-state]'));
const swatchButtons = Array.from(document.querySelectorAll('[data-palette]'));
const replayBtn = document.getElementById('btn-replay');
const debugToggleBtn = document.getElementById('btn-debug-toggle');
const debugContainerEl = document.getElementById('debug-container');

const initialPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
const initialParticleCount = selectAdaptiveParticleCount();
const initialPalette = PALETTES.morpho;

// Centralized live configuration (shared between runtime and Debug Panel)
const DEFAULTS = {
  particleCount: initialParticleCount,
  baseSize: window.innerWidth < 768 ? 1.25 : 1.15,
  alphaMult: 1.0,
  glowBoost: 0.42,
  additiveBlending: true,
  pixelRatio: initialPixelRatio,

  autoSequence: true,
  assembleProgress: 0,
  ringProgress: 0,
  assembleSpeed: 1.1,
  ringMorphSpeed: 1.05,
  butterflyHoldSec: 3.2,
  swirlStrength: 1.45,
  turbulence: 1.15,

  flapSpeed: 2.85,
  flapAmp: 0.68,
  hoverAmp: 0.13,
  tipLag: 0.44,
  pitchX: -0.14,

  ringSpinSpeed: 0.38,
  ringTiltX: 0.68,
  ringTiltZ: -0.24,
  ringScale: 1.0,
  ringWobble: 0.11,

  palette: 'morpho',
  colorPrimary: `#${initialPalette.primary.getHexString()}`,
  colorSecondary: `#${initialPalette.secondary.getHexString()}`,
  colorAccent: `#${initialPalette.accent.getHexString()}`,
  colorBody: `#${initialPalette.body.getHexString()}`,
  bgCenter: '#0b132b',
  bgEdge: '#04060d',
  shimmerSpeed: 1.8,

  cursorEnabled: true,
  cursorRadius: 1.55,
  cursorStrength: 1.0,
  autoRotate: true,
  autoRotateSpeed: 0.38,
  cameraFov: 45,
  showBottomHud: true,
};

const config = { ...DEFAULTS };

// High-performance renderer: MSAA off (soft additive shader particles don't need it)
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(config.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  config.cameraFov,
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
controls.autoRotate = config.autoRotate;
controls.autoRotateSpeed = config.autoRotateSpeed;

// Build single GPU particle system
function updatePerfCountLabel(count) {
  if (perfCountEl) {
    perfCountEl.textContent = `${Math.round(count / 1000)}k GPU pts`;
  }
}
updatePerfCountLabel(config.particleCount);

let geometry = createButterflyParticleGeometry(config.particleCount);

const uniforms = {
  uTime: { value: 0 },
  uAssemble: { value: 0 },
  uRingMorph: { value: 0 },
  uPixelRatio: { value: config.pixelRatio },
  uBaseSize: { value: config.baseSize },
  uAlphaMult: { value: config.alphaMult },
  uGlowBoost: { value: config.glowBoost },

  uFlapSpeed: { value: config.flapSpeed },
  uFlapAmp: { value: config.flapAmp },
  uHoverAmp: { value: config.hoverAmp },
  uTipLag: { value: config.tipLag },

  uRingSpinSpeed: { value: config.ringSpinSpeed },
  uRingTiltX: { value: config.ringTiltX },
  uRingTiltZ: { value: config.ringTiltZ },
  uRingScale: { value: config.ringScale },
  uRingWobble: { value: config.ringWobble },

  uSwirlStrength: { value: config.swirlStrength },
  uTurbulence: { value: config.turbulence },
  uShimmerSpeed: { value: config.shimmerSpeed },

  uMouse3D: { value: new THREE.Vector3(999, 999, 999) },
  uMouseActive: { value: 0 },
  uMouseRadius: { value: config.cursorRadius },
  uMouseStrength: { value: config.cursorStrength },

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
particles.rotation.x = config.pitchX;
scene.add(particles);

// --- Animation & Automatic Sequence State ---
const state = {
  assembleCurrent: 0,
  assembleTarget: 1,
  ringCurrent: 0,
  ringTarget: 0,
  autoSequence: config.autoSequence,
  butterflyHoldElapsed: 0,
  manualScrub: false,
  targetPalette: {
    primary: initialPalette.primary.clone(),
    secondary: initialPalette.secondary.clone(),
    accent: initialPalette.accent.clone(),
    body: initialPalette.body.clone(),
  },
};

function setActiveStateButton(name) {
  stateButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.state === name);
  });
}

function syncHudFromState() {
  const combined = state.assembleCurrent * 0.5 + state.ringCurrent * 0.5;
  if (sliderEl) sliderEl.value = combined.toFixed(3);
  if (combined < 0.25) setActiveStateButton('scatter');
  else if (combined < 0.75) setActiveStateButton('butterfly');
  else setActiveStateButton('ring');
}

function transitionTo(mode) {
  state.manualScrub = false;
  state.autoSequence = false;
  config.autoSequence = false;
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
  debugPanel?.refreshAll();
}

function replaySequence() {
  state.manualScrub = false;
  state.autoSequence = true;
  config.autoSequence = true;
  state.butterflyHoldElapsed = 0;
  state.assembleCurrent = 0;
  state.assembleTarget = 1;
  state.ringCurrent = 0;
  state.ringTarget = 0;
  config.assembleProgress = 0;
  config.ringProgress = 0;
  uniforms.uAssemble.value = 0;
  uniforms.uRingMorph.value = 0;
  setActiveStateButton('butterfly');
  debugPanel?.refreshAll();
}

function applyPalette(key) {
  const pal = PALETTES[key];
  if (!pal) return;
  state.targetPalette.primary.copy(pal.primary);
  state.targetPalette.secondary.copy(pal.secondary);
  state.targetPalette.accent.copy(pal.accent);
  state.targetPalette.body.copy(pal.body);
  document.documentElement.style.setProperty('--accent', pal.dot);
  swatchButtons.forEach((b) => b.classList.toggle('active', b.dataset.palette === key));
  debugPanel?.syncColors(key, pal);
}

function rebuildParticles(count) {
  const oldGeometry = geometry;
  geometry = createButterflyParticleGeometry(count);
  particles.geometry = geometry;
  oldGeometry.dispose();
  updatePerfCountLabel(count);
}

function resetCamera() {
  camera.position.set(0, 0.35, 7.6);
  controls.target.set(0, 0, 0);
  controls.update();
}

// Create comprehensive Debug Panel (lil-gui) inside positioned container
const debugPanel = createDebugPanel({
  container: debugContainerEl,
  config,
  defaults: DEFAULTS,
  palettes: PALETTES,
  uniforms,
  material,
  particles,
  renderer,
  camera,
  controls,
  state,
  actions: {
    rebuildParticles,
    applyPalette,
    transitionTo,
    replaySequence,
    resetCamera,
    syncHudFromState,
  },
});

let debugVisible = true;
function setDebugVisible(visible) {
  debugVisible = visible;
  debugContainerEl?.classList.toggle('is-hidden', !visible);
  debugPanel.gui.show(visible);
  debugToggleBtn?.classList.toggle('active', visible);
}
setDebugVisible(true);

debugToggleBtn?.addEventListener('click', () => {
  setDebugVisible(!debugVisible);
});

// Bottom HUD event bindings
stateButtons.forEach((btn) => {
  btn.addEventListener('click', () => transitionTo(btn.dataset.state));
});

replayBtn?.addEventListener('click', replaySequence);

sliderEl?.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  state.manualScrub = true;
  state.autoSequence = false;
  config.autoSequence = false;

  const assembleVal = Math.min(1, val * 2);
  const ringVal = Math.max(0, (val - 0.5) * 2);

  state.assembleCurrent = assembleVal;
  state.assembleTarget = assembleVal;
  state.ringCurrent = ringVal;
  state.ringTarget = ringVal;

  config.assembleProgress = assembleVal;
  config.ringProgress = ringVal;

  uniforms.uAssemble.value = assembleVal;
  uniforms.uRingMorph.value = ringVal;

  syncHudFromState();
});

swatchButtons.forEach((btn) => {
  btn.addEventListener('click', () => applyPalette(btn.dataset.palette));
});

window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  if (e.code === 'Space') {
    e.preventDefault();
    replaySequence();
  } else if (e.code === 'KeyD' || e.code === 'KeyH') {
    setDebugVisible(!debugVisible);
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

  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(config.pixelRatio);
  renderer.setSize(w, h);
  uniforms.uPixelRatio.value = config.pixelRatio;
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
    const assembleRate =
      state.assembleTarget > state.assembleCurrent
        ? config.assembleSpeed
        : config.assembleSpeed * 1.5;
    state.assembleCurrent +=
      (state.assembleTarget - state.assembleCurrent) * (1 - Math.exp(-assembleRate * dt));
    if (Math.abs(state.assembleTarget - state.assembleCurrent) < 0.0008) {
      state.assembleCurrent = state.assembleTarget;
    }
    uniforms.uAssemble.value = state.assembleCurrent;
    config.assembleProgress = state.assembleCurrent;

    if (state.autoSequence && state.assembleCurrent >= 0.985 && state.ringTarget < 0.5) {
      state.butterflyHoldElapsed += dt;
      if (state.butterflyHoldElapsed >= config.butterflyHoldSec) {
        state.ringTarget = 1;
        state.autoSequence = false;
        setActiveStateButton('ring');
      }
    }

    state.ringCurrent +=
      (state.ringTarget - state.ringCurrent) * (1 - Math.exp(-config.ringMorphSpeed * dt));
    if (Math.abs(state.ringTarget - state.ringCurrent) < 0.0008) {
      state.ringCurrent = state.ringTarget;
    }
    uniforms.uRingMorph.value = state.ringCurrent;
    config.ringProgress = state.ringCurrent;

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
  const pointerFresh = config.cursorEnabled && pointerInside && now - lastPointerMove < 1800;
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
