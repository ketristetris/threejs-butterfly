import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createButterflyParticleGeometry } from './geometry/butterflySampler.js';
import { loadLogoMeshData, createLogoParticleGeometry } from './geometry/logoSampler.js';
import { createDebugPanel } from './debug/debugPanel.js';
import vertexShader from './shaders/particles.vert.glsl?raw';
import logoVertexShader from './shaders/logoParticles.vert.glsl?raw';
import fragmentShader from './shaders/particles.frag.glsl?raw';
import './style.css';

// Color palettes for iridescent wings, sculpted ring, logo.glb, and body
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

function smoothstep01(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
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
const initialLogoCount = initialParticleCount >= 50000 ? 42000 : 30000;
const flyButterflyCount = initialParticleCount >= 50000 ? 18000 : 12000;
const initialPalette = PALETTES.gold;

// Centralized live configuration (shared between runtime and Debug Panel)
const DEFAULTS = {
  sceneMode: 'logo', // 'logo' (logo.glb 3-stage sequence) | 'butterfly' (Butterfly -> Ring)

  // Logo Animation (logo.glb)
  logoAutoPlay: true,
  logoTimeline: 0,
  logoSpeed: 1.0,
  logoSticksProgress: 0,
  logoSticksScatter: 1.35,
  logoSticksSize: 0.95,
  logoRightProgress: 0,
  logoFlightProgress: 0,
  logoButterflyScale: 0.42,
  logoFlightX: 1.85,
  logoFlightY: 1.45,
  logoFlightZ: 0.65,
  logoButterflyFlap: 3.4,
  logoButterflyFadeOut: false,
  logoArcProgress: 0,
  logoArcFeather: 0.14,
  logoScale: 1.0,
  logoParticleCount: initialLogoCount,
  logoAutoRotate: false,

  // Particles
  particleCount: initialParticleCount,
  baseSize: 1.1,
  alphaMult: 2.0,
  glowBoost: 1.5,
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
camera.position.set(0, 0.25, 9.4);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.minDistance = 3.2;
controls.maxDistance = 16.0;
controls.autoRotate = config.logoAutoRotate;
controls.autoRotateSpeed = config.autoRotateSpeed;

// =========================================================================
// 1. Main Butterfly -> Ring GPU Particle System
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
scene.add(particles);

// =========================================================================
// 2. Logo Sequence (logo.glb) + Flying 3D Butterfly Emerging from Right Part
// =========================================================================
const logoGroup = new THREE.Group();
logoGroup.visible = config.sceneMode === 'logo';
scene.add(logoGroup);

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
  uArcProgress: { value: 0 },
  uArcFeather: { value: config.logoArcFeather },
  uLogoScale: { value: config.logoScale },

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
logoGroup.add(logoPoints);

// Flying 3D Butterfly that launches out of the right part of logo.glb
const flyGeometry = createButterflyParticleGeometry(flyButterflyCount);
const flyUniforms = {
  uTime: { value: 0 },
  uAssemble: { value: 1 },
  uRingMorph: { value: 0 },
  uPixelRatio: { value: config.pixelRatio },
  uBaseSize: { value: config.baseSize },
  uAlphaMult: { value: 0 },
  uGlowBoost: { value: config.glowBoost },

  uFlapSpeed: { value: config.logoButterflyFlap },
  uFlapAmp: { value: Math.min(1.1, config.flapAmp * 1.15) },
  uHoverAmp: { value: config.hoverAmp },
  uTipLag: { value: config.tipLag },

  uRingSpinSpeed: { value: 0 },
  uRingTiltX: { value: 0 },
  uRingTiltZ: { value: 0 },
  uRingScale: { value: 1 },
  uRingWobble: { value: 0 },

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

const flyMaterial = new THREE.ShaderMaterial({
  vertexShader,
  fragmentShader,
  uniforms: flyUniforms,
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: THREE.AdditiveBlending,
});

const flyButterfly = new THREE.Points(flyGeometry, flyMaterial);
flyButterfly.visible = false;
logoGroup.add(flyButterfly);

// Origin inside the right part of logo.glb (updated dynamically once GLB loads)
const rightLaunchOrigin = new THREE.Vector3(1.05, 0.12, 0.1);
const bezierP0 = new THREE.Vector3();
const bezierP1 = new THREE.Vector3();
const bezierP2 = new THREE.Vector3();
const bezierP3 = new THREE.Vector3();
const flightPosNow = new THREE.Vector3();
const flightPosAhead = new THREE.Vector3();
const flightTangent = new THREE.Vector3();

function evalFlightBezier(t, out) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  out.set(
    uuu * bezierP0.x + 3 * uu * t * bezierP1.x + 3 * u * tt * bezierP2.x + ttt * bezierP3.x,
    uuu * bezierP0.y + 3 * uu * t * bezierP1.y + 3 * u * tt * bezierP2.y + ttt * bezierP3.y,
    uuu * bezierP0.z + 3 * uu * t * bezierP1.z + 3 * u * tt * bezierP2.z + ttt * bezierP3.z
  );
  return out;
}

function updateFlyingButterfly(flightProgress, elapsed) {
  if (flightProgress <= 0.002) {
    flyButterfly.visible = false;
    flyUniforms.uAlphaMult.value = 0;
    return;
  }

  flyButterfly.visible = true;

  const s = config.logoScale;
  bezierP0.copy(rightLaunchOrigin).multiplyScalar(s);
  bezierP1.set(
    bezierP0.x + config.logoFlightX * 0.32 + 0.55 * s,
    bezierP0.y + config.logoFlightY * 0.45 + 0.45 * s,
    bezierP0.z + config.logoFlightZ * 0.55 + 0.65 * s
  );
  bezierP2.set(
    bezierP0.x + config.logoFlightX * 0.88,
    bezierP0.y + config.logoFlightY * 1.15,
    bezierP0.z + config.logoFlightZ * 0.95
  );
  bezierP3.set(
    bezierP0.x + config.logoFlightX,
    bezierP0.y + config.logoFlightY,
    bezierP0.z + config.logoFlightZ
  );

  // Smooth S-curve along flight trajectory
  const easedT = smoothstep01(flightProgress);
  evalFlightBezier(easedT, flightPosNow);
  evalFlightBezier(Math.min(1, easedT + 0.025), flightPosAhead);
  flightTangent.subVectors(flightPosAhead, flightPosNow);

  // Gentle post-flight hovering motion once the butterfly finishes flying out
  const settleHover = smoothstep01((flightProgress - 0.78) / 0.22);
  flyButterfly.position.set(
    flightPosNow.x + Math.sin(elapsed * 0.9) * 0.08 * settleHover,
    flightPosNow.y + Math.cos(elapsed * 1.25) * 0.1 * settleHover,
    flightPosNow.z + Math.sin(elapsed * 0.7) * 0.06 * settleHover
  );

  // Blossom rapidly from particles right out of the logo's right wing
  const emerge = smoothstep01(flightProgress / 0.24);
  const scaleNow = THREE.MathUtils.lerp(0.16, config.logoButterflyScale, emerge);
  flyButterfly.scale.setScalar(scaleNow);

  // Start slightly dispersed right inside the right wing, then lock crisp into butterfly
  flyUniforms.uAssemble.value = THREE.MathUtils.lerp(0.62, 1.0, emerge);

  // Dynamic banking while flying out, settling into a flattering 3/4 view beside the logo
  const bankAmount = Math.sin(easedT * Math.PI);
  const pitchAngle = THREE.MathUtils.lerp(-0.42, -0.34, settleHover) - bankAmount * 0.22;
  const yawAngle = THREE.MathUtils.lerp(-0.55, -0.28, settleHover) + bankAmount * 0.28;
  const rollAngle =
    Math.atan2(flightTangent.y, Math.max(0.25, Math.abs(flightTangent.x))) * 0.35 * bankAmount -
    0.16 * (1 - bankAmount);
  flyButterfly.rotation.set(pitchAngle, yawAngle, rollAngle);

  // Alpha: fade in quickly at launch, optional graceful fade-out at end of flight
  const fadeIn = smoothstep01(flightProgress / 0.14);
  const fadeOut = config.logoButterflyFadeOut
    ? 1.0 - smoothstep01((flightProgress - 0.76) / 0.24)
    : 1.0;
  flyUniforms.uAlphaMult.value = config.alphaMult * fadeIn * fadeOut;
}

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

  // Logo 3-stage sequence state
  logoAutoPlay: config.logoAutoPlay,
  logoManualStage: false,
  logoTimeline: 0,
  logoLoaded: false,

  targetPalette: {
    primary: initialPalette.primary.clone(),
    secondary: initialPalette.secondary.clone(),
    accent: initialPalette.accent.clone(),
    body: initialPalette.body.clone(),
  },
};

function updateTelemetryBadge() {
  if (config.sceneMode === 'logo') {
    const totalPts = config.logoParticleCount + flyButterflyCount;
    if (perfCountEl) perfCountEl.textContent = `${Math.round(totalPts / 1000)}k GPU pts`;
    if (perfDrawEl) perfDrawEl.textContent = '2 draw calls';
  } else {
    if (perfCountEl) {
      perfCountEl.textContent = `${Math.round(config.particleCount / 1000)}k GPU pts`;
    }
    if (perfDrawEl) perfDrawEl.textContent = '1 draw call';
  }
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

function applyLogoTimelineToStages(t) {
  const round3 = (v) => Math.round(clamp01(v) * 1000) / 1000;
  // Stage 1 (0.00 -> 0.38): Two leftmost sticks gradually form from small particles
  const sticks = round3(t / 0.38);
  // Stage 2a (0.30 -> 0.56): Right butterfly-wing part of logo.glb blooms
  const right = round3((t - 0.30) / 0.26);
  // Stage 2b (0.34 -> 0.72): Living 3D butterfly flies out from the right part
  const flight = round3((t - 0.34) / 0.38);
  // Stage 3 (0.68 -> 1.00): Top arc reveals strictly left -> right
  const arc = round3((t - 0.68) / 0.32);

  config.logoTimeline = round3(t);
  config.logoSticksProgress = sticks;
  config.logoRightProgress = right;
  config.logoFlightProgress = flight;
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
  } else if (stage === 'flight') {
    config.logoFlightProgress = val;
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

function replayLogoSequence() {
  if (config.sceneMode !== 'logo') setSceneMode('logo');
  state.logoAutoPlay = true;
  config.logoAutoPlay = true;
  state.logoManualStage = false;
  state.logoTimeline = 0;
  applyLogoTimelineToStages(0);
  setActiveStateButton('logo');
  debugPanel?.refreshAll();
}

function setSceneMode(mode) {
  config.sceneMode = mode;
  const isLogo = mode === 'logo';
  logoGroup.visible = isLogo;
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
    replayLogoSequence();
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

function rebuildLogoParticles(count) {
  config.logoParticleCount = count;
  if (!logoMeshData) return;
  const oldGeometry = logoGeometry;
  logoGeometry = createLogoParticleGeometry(logoMeshData, count);
  logoPoints.geometry = logoGeometry;
  oldGeometry.dispose();
  updateTelemetryBadge();
}

function resetCamera() {
  camera.position.set(0, 0.25, 9.4);
  controls.target.set(0, 0, 0);
  controls.update();
}

// Load logo.glb asynchronously and build its GPU particle cloud
loadLogoMeshData('./models/logo.glb')
  .then((data) => {
    logoMeshData = data;
    rightLaunchOrigin.set(
      data.bounds.rightPart.center[0],
      data.bounds.rightPart.center[1] + 0.1,
      data.bounds.rightPart.center[2] + 0.08
    );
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
  flyUniforms,
  material,
  logoMaterial,
  flyMaterial,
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
    syncAutoRotate,
    resetCamera,
    syncHudFromState,
  },
});

let debugVisible = false;
function setDebugVisible(visible) {
  debugVisible = visible;
  debugContainerEl?.classList.toggle('is-hidden', !visible);
  debugPanel.gui.show(visible);
  debugToggleBtn?.classList.toggle('active', visible);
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

  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(config.pixelRatio);
  renderer.setSize(w, h);
  uniforms.uPixelRatio.value = config.pixelRatio;
  logoUniforms.uPixelRatio.value = config.pixelRatio;
  flyUniforms.uPixelRatio.value = config.pixelRatio;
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
  flyUniforms.uTime.value = elapsed;

  // --- Update Active Mode ---
  if (config.sceneMode === 'logo') {
    if (state.logoLoaded && state.logoAutoPlay && !state.logoManualStage) {
      // Total default sequence ~7.5 seconds at logoSpeed = 1.0
      state.logoTimeline = clamp01(state.logoTimeline + (dt * config.logoSpeed) / 7.5);
      applyLogoTimelineToStages(state.logoTimeline);
      if (state.logoTimeline >= 1) {
        state.logoAutoPlay = false;
        config.logoAutoPlay = false;
      }
    }
    updateFlyingButterfly(config.logoFlightProgress, elapsed);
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

  // Smoothly interpolate active color palette across all particle shaders
  const colorLerp = 1 - Math.exp(-4.5 * dt);
  uniforms.uColorPrimary.value.lerp(state.targetPalette.primary, colorLerp);
  uniforms.uColorSecondary.value.lerp(state.targetPalette.secondary, colorLerp);
  uniforms.uColorAccent.value.lerp(state.targetPalette.accent, colorLerp);
  uniforms.uColorBody.value.lerp(state.targetPalette.body, colorLerp);

  logoUniforms.uColorPrimary.value.copy(uniforms.uColorPrimary.value);
  logoUniforms.uColorSecondary.value.copy(uniforms.uColorSecondary.value);
  logoUniforms.uColorAccent.value.copy(uniforms.uColorAccent.value);
  logoUniforms.uColorBody.value.copy(uniforms.uColorBody.value);

  flyUniforms.uColorPrimary.value.copy(uniforms.uColorPrimary.value);
  flyUniforms.uColorSecondary.value.copy(uniforms.uColorSecondary.value);
  flyUniforms.uColorAccent.value.copy(uniforms.uColorAccent.value);
  flyUniforms.uColorBody.value.copy(uniforms.uColorBody.value);

  // Update 3D pointer repulsion in active object's local space
  const pointerFresh = config.cursorEnabled && pointerInside && now - lastPointerMove < 1800;
  const targetActive = pointerFresh ? 1 : 0;
  const nextActive =
    uniforms.uMouseActive.value +
    (targetActive - uniforms.uMouseActive.value) * (1 - Math.exp(-7.0 * dt));
  uniforms.uMouseActive.value = nextActive;
  logoUniforms.uMouseActive.value = nextActive;
  flyUniforms.uMouseActive.value = nextActive;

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

        hitLocal.copy(hitWorld);
        flyButterfly.worldToLocal(hitLocal);
        flyUniforms.uMouse3D.value.lerp(hitLocal, mouseLerp);
      } else {
        hitLocal.copy(hitWorld);
        particles.worldToLocal(hitLocal);
        uniforms.uMouse3D.value.lerp(hitLocal, mouseLerp);
      }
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
