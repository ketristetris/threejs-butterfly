import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createButterflyParticleGeometry } from './geometry/butterflySampler.js';
import { loadLogoMeshData, createLogoParticleGeometry } from './geometry/logoSampler.js';
import { createDebugPanel } from './debug/debugPanel.js';
import vertexShader from './shaders/particles.vert.glsl?raw';
import logoVertexShader from './shaders/logoParticles.vert.glsl?raw';
import fragmentShader from './shaders/particles.frag.glsl?raw';
import './style.css';

// Color palettes for logo.glb, iridescent wings, sculpted ring, and body
const PALETTES = {
  gold: {
    primary: new THREE.Color('#b77606'),
    secondary: new THREE.Color('#af7f2c'),
    accent: new THREE.Color('#fff1c1'),
    body: new THREE.Color('#ffffff'),
    dot: '#e5a93c',
  },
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
};

function selectAdaptiveParticleCount() {
  const isSmallScreen = window.innerWidth < 768;
  const cores = navigator.hardwareConcurrency || 4;
  if (isSmallScreen || cores <= 4) return 25000;
  if (cores >= 8) return 54000;
  return 40000;
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

const canvas = document.getElementById('scene');
const perfFpsEl = document.getElementById('perf-fps');
const perfCountEl = document.getElementById('perf-count');
const perfDrawEl = document.getElementById('perf-draws');
const sliderEl = document.getElementById('morph-slider');
const stateButtons = Array.from(document.querySelectorAll('[data-state]'));
const swatchButtons = Array.from(document.querySelectorAll('[data-palette]'));
const replayBtn = document.getElementById('btn-replay');
const debugToggleBtn = document.getElementById('btn-debug-toggle');
const debugContainerEl = document.getElementById('debug-container');

const initialPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
const initialParticleCount = selectAdaptiveParticleCount();
const initialPalette = PALETTES.gold;

// Centralized live configuration (shared between runtime and Debug Panel)
const DEFAULTS = {
  sceneMode: 'logo', // 'logo' (logo.glb 3-stage sequence) | 'butterfly' (Butterfly -> Ring)

  // Logo Animation (logo.glb — 1 draw call, area-balanced density + per-stage launch speeds)
  logoAutoPlay: true,
  logoTimeline: 0,
  logoSpeed: 1.0,
  logoStageDelay: 1.45,
  logoSticksSpeed: 1.0,
  logoRightSpeed: 1.0,
  logoArcSpeed: 1.0,
  logoSticksProgress: 0,
  logoSticksScatter: 1.05,
  logoSticksSize: 0.95,
  logoRightProgress: 0,
  logoFlyFromX: 4.4,
  logoFlyFromY: 0.45,
  logoFlyFromZ: 0.85,
  logoArcProgress: 0,
  logoArcFeather: 0.22,
  logoArcFlyFromX: 0.0,
  logoArcDensity: 1.0,
  logoAutoDisperse: false,
  logoDisperseHold: 2.5,
  logoDisperseSpeed: 0.75,
  logoDisperseProgress: 0,
  logoNoiseStrength: 0.15,
  logoNoiseScale: 0.72,
  logoNoiseSpeed: 0.06,
  logoIdleDrift: 0.17,
  logoSettleNoise: 0.022,
  logoSparkleIntensity: 1.1,
  logoScale: 1.0,
  logoParticleCount: initialParticleCount,
  logoAutoRotate: false,

  // Particles
  particleCount: initialParticleCount,
  baseSize: 1.35,
  alphaMult: 2.15,
  glowBoost: 2.0,
  additiveBlending: true,
  pixelRatio: initialPixelRatio,

  // Morph & Sequence (Butterfly -> Ring)
  autoSequence: true,
  assembleProgress: 0,
  ringProgress: 0,
  assembleSpeed: 1.1,
  ringMorphSpeed: 1.05,
  butterflyHoldSec: 3.2,
  swirlStrength: 1.45,
  turbulence: 1.15,

  // Butterfly
  flapSpeed: 1.0,
  flapAmp: 0.78,
  hoverAmp: 0.13,
  tipLag: 1.2,
  pitchX: -0.58,

  // Ring
  ringSpinSpeed: -0.08,
  ringTiltX: 0.82,
  ringTiltZ: 0.82,
  ringScale: 1.1,
  ringWobble: 0.09,

  // Colors & Background
  palette: 'gold',
  colorPrimary: `#${initialPalette.primary.getHexString()}`,
  colorSecondary: `#${initialPalette.secondary.getHexString()}`,
  colorAccent: `#${initialPalette.accent.getHexString()}`,
  colorBody: `#${initialPalette.body.getHexString()}`,
  bgCenter: '#2c1e1c',
  bgEdge: '#04050c',
  shimmerSpeed: 5.0,

  // Interaction & Camera
  cursorEnabled: true,
  cursorRadius: 3.5,
  cursorStrength: 0.4,
  mouseParallax: true,
  mouseParallaxStrength: 0.065,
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

// Subtle inverse mouse-parallax rig (never fights OrbitControls)
const parallaxRig = new THREE.Group();
scene.add(parallaxRig);

const camera = new THREE.PerspectiveCamera(
  config.cameraFov,
  window.innerWidth / window.innerHeight,
  0.1,
  60
);
camera.position.set(0, 0.18, 8.6);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 3.2;
controls.maxDistance = 16.0;
controls.autoRotate = config.logoAutoRotate;
controls.autoRotateSpeed = config.autoRotateSpeed;

// =========================================================================
// 1. Butterfly -> Ring GPU Particle System (separate mode)
// =========================================================================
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
particles.visible = config.sceneMode === 'butterfly';
parallaxRig.add(particles);

// =========================================================================
// 2. Logo Sequence (logo.glb ONLY — 1 draw call, zero hard edges, 3D curl noise)
// =========================================================================
const logoUniforms = {
  uTime: { value: 0 },
  uPixelRatio: { value: config.pixelRatio },
  uBaseSize: { value: config.baseSize },
  uAlphaMult: { value: config.alphaMult },
  uGlowBoost: { value: config.glowBoost },
  uShimmerSpeed: { value: config.shimmerSpeed },

  uSticksProgress: { value: 0 },
  uSticksScatter: { value: config.logoSticksScatter },
  uSticksSizeMult: { value: config.logoSticksSize },
  uRightProgress: { value: 0 },
  uButterflyFlyOffset: {
    value: new THREE.Vector3(config.logoFlyFromX, config.logoFlyFromY, config.logoFlyFromZ),
  },
  uArcProgress: { value: 0 },
  uArcFeather: { value: config.logoArcFeather },
  uArcFlyFromX: { value: config.logoArcFlyFromX },
  uDisperse: { value: 0 },
  uLogoScale: { value: config.logoScale },

  uNoiseScale: { value: config.logoNoiseScale },
  uNoiseStrength: { value: config.logoNoiseStrength },
  uNoiseSpeed: { value: config.logoNoiseSpeed },
  uIdleDrift: { value: config.logoIdleDrift },
  uSettleNoise: { value: config.logoSettleNoise },
  uSparkleIntensity: { value: config.logoSparkleIntensity },

  uMouse3D: { value: new THREE.Vector3(999, 999, 999) },
  uMouseActive: { value: 0 },
  uMouseRadius: { value: config.cursorRadius },
  uMouseStrength: { value: config.cursorStrength },

  uColorPrimary: { value: initialPalette.primary.clone() },
  uColorSecondary: { value: initialPalette.secondary.clone() },
  uColorAccent: { value: initialPalette.accent.clone() },
  uColorBody: { value: initialPalette.body.clone() },
};

const logoMaterial = new THREE.ShaderMaterial({
  vertexShader: logoVertexShader,
  fragmentShader,
  uniforms: logoUniforms,
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: THREE.AdditiveBlending,
});

let logoMeshData = null;
let logoGeometry = new THREE.BufferGeometry();
const logoPoints = new THREE.Points(logoGeometry, logoMaterial);
logoPoints.visible = config.sceneMode === 'logo';
parallaxRig.add(logoPoints);

// =========================================================================
// 3. Unified State & Sequence Choreography
// =========================================================================
const state = {
  // Butterfly -> Ring state
  assembleCurrent: 0,
  assembleTarget: 1,
  ringCurrent: 0,
  ringTarget: 0,
  autoSequence: config.autoSequence,
  butterflyHoldElapsed: 0,
  manualScrub: false,

  // Logo sequence & disperse state
  logoAutoPlay: config.logoAutoPlay,
  logoManualStage: false,
  logoTimeline: 0,
  logoLoaded: false,
  logoDisperseCurrent: 0,
  logoDisperseTarget: 0,
  logoDisperseHoldElapsed: 0,
  logoDisperseManual: false,

  targetPalette: {
    primary: initialPalette.primary.clone(),
    secondary: initialPalette.secondary.clone(),
    accent: initialPalette.accent.clone(),
    body: initialPalette.body.clone(),
  },
};

function updateTelemetryBadge() {
  const count =
    config.sceneMode === 'logo' ? config.logoParticleCount : config.particleCount;
  if (perfCountEl) perfCountEl.textContent = `${Math.round(count / 1000)}k GPU pts`;
  if (perfDrawEl) perfDrawEl.textContent = '1 draw call';
}

function syncAutoRotate() {
  controls.autoRotate =
    config.sceneMode === 'logo' ? config.logoAutoRotate : config.autoRotate;
}

function setActiveStateButton(name) {
  stateButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.state === name);
  });
}

function getLogoTimingProfile() {
  const d1 = 2.6 / Math.max(0.2, config.logoSticksSpeed);
  const d2 = 2.7 / Math.max(0.2, config.logoRightSpeed);
  const d3 = 2.6 / Math.max(0.2, config.logoArcSpeed);
  const t1 = config.logoStageDelay;
  // Letter V (left sticks + top arc) starts together at t = 0; butterfly wing launches after Stage Delay
  const total = Math.max(d1, d3, t1 + d2);
  return { d1, d2, d3, t1, total };
}

function applyLogoTimelineToStages(t) {
  const round3 = (v) => Math.round(clamp01(v) * 1000) / 1000;
  const { d1, d2, d3, t1, total } = getLogoTimingProfile();
  const elapsed = clamp01(t) * total;

  const sticks = round3(elapsed / d1);
  const arc = round3(elapsed / d3);
  const right = round3((elapsed - t1) / d2);

  config.logoTimeline = round3(t);
  config.logoSticksProgress = sticks;
  config.logoRightProgress = right;
  config.logoArcProgress = arc;

  logoUniforms.uSticksProgress.value = sticks;
  logoUniforms.uRightProgress.value = right;
  logoUniforms.uArcProgress.value = arc;

  if (sliderEl && config.sceneMode === 'logo') {
    sliderEl.value = t.toFixed(3);
  }
}

function setLogoManualStage(stage, val) {
  if (config.sceneMode !== 'logo') setSceneMode('logo');
  state.logoAutoPlay = false;
  config.logoAutoPlay = false;
  state.logoManualStage = true;

  if (stage === 'sticks') {
    config.logoSticksProgress = val;
    logoUniforms.uSticksProgress.value = val;
  } else if (stage === 'right') {
    config.logoRightProgress = val;
    logoUniforms.uRightProgress.value = val;
  } else if (stage === 'arc') {
    config.logoArcProgress = val;
    logoUniforms.uArcProgress.value = val;
  }
}

function scrubLogoTimeline(t) {
  if (config.sceneMode !== 'logo') setSceneMode('logo');
  state.logoAutoPlay = false;
  config.logoAutoPlay = false;
  state.logoManualStage = false;
  state.logoTimeline = clamp01(t);
  applyLogoTimelineToStages(state.logoTimeline);
}

function setLogoDisperseProgress(val) {
  if (config.sceneMode !== 'logo') setSceneMode('logo');
  const clamped = clamp01(val);
  state.logoDisperseManual = true;
  state.logoDisperseCurrent = clamped;
  state.logoDisperseTarget = clamped;
  config.logoDisperseProgress = Math.round(clamped * 1000) / 1000;
  logoUniforms.uDisperse.value = clamped;
  setActiveStateButton(clamped > 0.35 ? 'scatter' : 'logo');
}

function triggerLogoDisperse() {
  if (config.sceneMode !== 'logo') setSceneMode('logo');
  // Ensure logo is formed so particles lift cleanly from the assembled logo
  if (state.logoTimeline < 0.99) {
    state.logoAutoPlay = false;
    config.logoAutoPlay = false;
    state.logoTimeline = 1;
    applyLogoTimelineToStages(1);
  }
  state.logoDisperseManual = false;
  state.logoDisperseTarget = 1;
  setActiveStateButton('scatter');
  debugPanel?.refreshAll();
}

function replayLogoSequence() {
  if (config.sceneMode !== 'logo') setSceneMode('logo');
  state.logoAutoPlay = true;
  config.logoAutoPlay = true;
  state.logoManualStage = false;
  state.logoTimeline = 0;
  state.logoDisperseManual = false;
  state.logoDisperseCurrent = 0;
  state.logoDisperseTarget = 0;
  state.logoDisperseHoldElapsed = 0;
  config.logoDisperseProgress = 0;
  logoUniforms.uDisperse.value = 0;
  applyLogoTimelineToStages(0);
  setActiveStateButton('logo');
  debugPanel?.refreshAll();
}

function setSceneMode(mode) {
  config.sceneMode = mode;
  const isLogo = mode === 'logo';
  logoPoints.visible = isLogo;
  particles.visible = !isLogo;
  syncAutoRotate();
  updateTelemetryBadge();

  if (isLogo) {
    setActiveStateButton('logo');
    if (sliderEl) sliderEl.value = state.logoTimeline.toFixed(3);
  } else {
    syncHudFromState();
  }
  debugPanel?.refreshAll();
}

function syncHudFromState() {
  if (config.sceneMode === 'logo') {
    if (sliderEl) sliderEl.value = state.logoTimeline.toFixed(3);
    setActiveStateButton('logo');
    return;
  }
  const combined = state.assembleCurrent * 0.5 + state.ringCurrent * 0.5;
  if (sliderEl) sliderEl.value = combined.toFixed(3);
  if (combined < 0.25) setActiveStateButton('scatter');
  else if (combined < 0.75) setActiveStateButton('butterfly');
  else setActiveStateButton('ring');
}

function transitionTo(mode) {
  if (mode === 'logo') {
    if (config.sceneMode === 'logo' && state.logoDisperseTarget > 0.5) {
      // Smoothly re-assemble from dispersed cloud back into the logo
      state.logoDisperseManual = false;
      state.logoDisperseTarget = 0;
      state.logoDisperseHoldElapsed = 0;
      setActiveStateButton('logo');
      debugPanel?.refreshAll();
      return;
    }
    replayLogoSequence();
    return;
  }

  // Clicking Disperse while in Logo mode disperses the logo sparkles!
  if (mode === 'scatter' && config.sceneMode === 'logo') {
    triggerLogoDisperse();
    return;
  }

  if (config.sceneMode !== 'butterfly') {
    setSceneMode('butterfly');
  }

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
  if (config.sceneMode !== 'butterfly') {
    setSceneMode('butterfly');
  }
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
  updateTelemetryBadge();
}

function rebuildLogoParticles(count = config.logoParticleCount) {
  config.logoParticleCount = count;
  if (!logoMeshData) return;
  const oldGeometry = logoGeometry;
  logoGeometry = createLogoParticleGeometry(
    logoMeshData,
    count,
    config.logoArcDensity
  );
  logoPoints.geometry = logoGeometry;
  oldGeometry.dispose();
  updateTelemetryBadge();
}

function resetCamera() {
  camera.position.set(0, 0.18, 8.6);
  controls.target.set(0, 0, 0);
  controls.update();
}

// Load logo.glb asynchronously and build its soft-sparkle GPU particle cloud
loadLogoMeshData('./models/logo.glb')
  .then((data) => {
    logoMeshData = data;
    rebuildLogoParticles(config.logoParticleCount);
    state.logoLoaded = true;
    if (config.sceneMode === 'logo') {
      replayLogoSequence();
    }
  })
  .catch((err) => {
    console.error('Failed to load logo.glb:', err);
    setSceneMode('butterfly');
  });

// Create comprehensive Debug Panel (lil-gui) inside positioned container
const debugPanel = createDebugPanel({
  container: debugContainerEl,
  config,
  defaults: DEFAULTS,
  palettes: PALETTES,
  uniforms,
  logoUniforms,
  material,
  logoMaterial,
  particles,
  renderer,
  camera,
  controls,
  state,
  actions: {
    rebuildParticles,
    rebuildLogoParticles,
    applyPalette,
    setSceneMode,
    transitionTo,
    replaySequence,
    replayLogoSequence,
    scrubLogoTimeline,
    setLogoManualStage,
    setLogoDisperseProgress,
    triggerLogoDisperse,
    syncAutoRotate,
    resetCamera,
    syncHudFromState,
  },
});

const isMobileViewport = () => window.matchMedia('(max-width: 768px)').matches;

let debugVisible = false;
function setDebugVisible(visible) {
  const nextVisible = isMobileViewport() ? false : visible;
  debugVisible = nextVisible;
  debugContainerEl?.classList.toggle('is-hidden', !nextVisible);
  debugPanel.gui.show(nextVisible);
  debugToggleBtn?.classList.toggle('active', nextVisible);
}
setDebugVisible(false);
updateTelemetryBadge();
setActiveStateButton(config.sceneMode === 'logo' ? 'logo' : 'butterfly');

debugToggleBtn?.addEventListener('click', () => {
  setDebugVisible(!debugVisible);
});

// Bottom HUD event bindings
stateButtons.forEach((btn) => {
  btn.addEventListener('click', () => transitionTo(btn.dataset.state));
});

replayBtn?.addEventListener('click', () => {
  if (config.sceneMode === 'logo') replayLogoSequence();
  else replaySequence();
});

sliderEl?.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  if (config.sceneMode === 'logo') {
    scrubLogoTimeline(val);
    return;
  }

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
    if (config.sceneMode === 'logo') replayLogoSequence();
    else replaySequence();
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

  if (isMobileViewport() && debugVisible) {
    setDebugVisible(false);
  }

  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(config.pixelRatio);
  renderer.setSize(w, h);
  uniforms.uPixelRatio.value = config.pixelRatio;
  logoUniforms.uPixelRatio.value = config.pixelRatio;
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

  const elapsed = uniforms.uTime.value + dt;
  uniforms.uTime.value = elapsed;
  logoUniforms.uTime.value = elapsed;

  if (config.sceneMode === 'logo') {
    if (state.logoLoaded && state.logoAutoPlay && !state.logoManualStage) {
      const { total } = getLogoTimingProfile();
      state.logoTimeline = clamp01(state.logoTimeline + (dt * config.logoSpeed) / total);
      applyLogoTimelineToStages(state.logoTimeline);
      if (state.logoTimeline >= 1) {
        state.logoAutoPlay = false;
        config.logoAutoPlay = false;
      }
    }

    // Optional Auto-Disperse after logo finishes assembling & holds briefly
    if (
      state.logoLoaded &&
      config.logoAutoDisperse &&
      !state.logoDisperseManual &&
      state.logoTimeline >= 0.995 &&
      state.logoDisperseTarget < 0.5
    ) {
      state.logoDisperseHoldElapsed += dt;
      if (state.logoDisperseHoldElapsed >= config.logoDisperseHold) {
        state.logoDisperseTarget = 1;
        setActiveStateButton('scatter');
      }
    }

    if (!state.logoDisperseManual) {
      state.logoDisperseCurrent +=
        (state.logoDisperseTarget - state.logoDisperseCurrent) *
        (1 - Math.exp(-config.logoDisperseSpeed * dt));
      if (Math.abs(state.logoDisperseTarget - state.logoDisperseCurrent) < 0.0008) {
        state.logoDisperseCurrent = state.logoDisperseTarget;
      }
      logoUniforms.uDisperse.value = state.logoDisperseCurrent;
      config.logoDisperseProgress = Math.round(state.logoDisperseCurrent * 1000) / 1000;
    }
  } else if (!state.manualScrub) {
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

  // Smoothly interpolate active color palette across both shaders
  const colorLerp = 1 - Math.exp(-4.5 * dt);
  uniforms.uColorPrimary.value.lerp(state.targetPalette.primary, colorLerp);
  uniforms.uColorSecondary.value.lerp(state.targetPalette.secondary, colorLerp);
  uniforms.uColorAccent.value.lerp(state.targetPalette.accent, colorLerp);
  uniforms.uColorBody.value.lerp(state.targetPalette.body, colorLerp);

  logoUniforms.uColorPrimary.value.copy(uniforms.uColorPrimary.value);
  logoUniforms.uColorSecondary.value.copy(uniforms.uColorSecondary.value);
  logoUniforms.uColorAccent.value.copy(uniforms.uColorAccent.value);
  logoUniforms.uColorBody.value.copy(uniforms.uColorBody.value);

  // Update 3D pointer repulsion in active object's local space
  const pointerFresh = config.cursorEnabled && pointerInside && now - lastPointerMove < 1800;
  const targetActive = pointerFresh ? 1 : 0;
  const nextActive =
    uniforms.uMouseActive.value +
    (targetActive - uniforms.uMouseActive.value) * (1 - Math.exp(-7.0 * dt));
  uniforms.uMouseActive.value = nextActive;
  logoUniforms.uMouseActive.value = nextActive;

  if (nextActive > 0.01) {
    camera.getWorldDirection(planeNormal).negate();
    interactPlane.setFromNormalAndCoplanarPoint(planeNormal, scene.position);
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(interactPlane, hitWorld)) {
      const mouseLerp = 1 - Math.exp(-16.0 * dt);
      if (config.sceneMode === 'logo') {
        hitLocal.copy(hitWorld);
        logoPoints.worldToLocal(hitLocal);
        logoUniforms.uMouse3D.value.lerp(hitLocal, mouseLerp);
      } else {
        hitLocal.copy(hitWorld);
        particles.worldToLocal(hitLocal);
        uniforms.uMouse3D.value.lerp(hitLocal, mouseLerp);
      }
    }
  }

  // Subtle inverse parallax tilt: cursor top-left (-x, +y) -> gently tilts toward bottom-right
  const parallaxActive = config.mouseParallax && pointerInside;
  const targetTiltY = parallaxActive ? -pointerNDC.x * config.mouseParallaxStrength : 0;
  const targetTiltX = parallaxActive ? pointerNDC.y * config.mouseParallaxStrength : 0;
  const tiltLerp = 1 - Math.exp(-3.0 * dt);
  parallaxRig.rotation.y += (targetTiltY - parallaxRig.rotation.y) * tiltLerp;
  parallaxRig.rotation.x += (targetTiltX - parallaxRig.rotation.x) * tiltLerp;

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
