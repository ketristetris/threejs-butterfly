import * as THREE from 'three';
import { loadLogoMeshData, createLogoParticleGeometry } from './geometry/logoSampler.js';
import { createJewelryStudioLighting, loadRingModel } from './scene/ringModel.js';
import logoVertexShader from './shaders/logoParticles.vert.glsl?raw';
import fragmentShader from './shaders/particles.frag.glsl?raw';
import './style.css';

// Color palettes for logo.glb golden particles & studio accent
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

const isMobileDevice =
  window.matchMedia('(max-width: 768px)').matches ||
  window.matchMedia('(pointer: coarse)').matches ||
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

function selectAdaptiveParticleCount() {
  if (isMobileDevice) return 14000;
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 4) return 28000;
  if (cores >= 8) return 54000;
  return 42000;
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

// Silky gravity drop with subtle cushioned velvet settle at y = 0
function easeDropSettle(t) {
  const x = clamp01(t);
  if (x >= 1) return 1;
  const inv = 1 - x;
  const base = 1 - inv * inv * inv * inv;
  const cushion = Math.sin(x * Math.PI * 1.85) * 0.03 * inv * x;
  return base + cushion;
}

// Smooth quintic ease-out for graceful own-axis spin deceleration into resting pose
function easeOutQuint(t) {
  const x = clamp01(t);
  const inv = 1 - x;
  return 1 - inv * inv * inv * inv * inv;
}

const canvas = document.getElementById('scene');
const perfFpsEl = document.getElementById('perf-fps');
const perfCountEl = document.getElementById('perf-count');
const perfDrawEl = document.getElementById('perf-draws');
const sliderEl = document.getElementById('morph-slider');
const stateButtons = Array.from(document.querySelectorAll('[data-state]'));
const swatchButtons = Array.from(document.querySelectorAll('[data-palette]'));
const replayBtn = document.getElementById('btn-replay');

const initialPixelRatio = isMobileDevice
  ? Math.min(window.devicePixelRatio || 1, 1.5)
  : Math.min(window.devicePixelRatio || 1, 2);
const initialParticleCount = selectAdaptiveParticleCount();
const initialPalette = PALETTES.gold;

// Centralized live configuration (shared between runtime and Debug Panel)
const DEFAULTS = {
  // Full Cinematic Sequence: Logo -> Hold (2.7s) -> Disperse -> 3D Ring Drops Facing Viewer
  autoSequence: true,
  logoHoldSec: 2.7,
  logoDisperseSpeed: 0.85,
  logoDisperseProgress: 0,
  ringDropAtDisperse: 0.42,
  ringDropDuration: 4.0,
  ringDropProgress: 0,
  ringStartY: 7.8,
  ringScale: 1.0,
  keepDispersedDust: true,
  dustKeepRatio: isMobileDevice ? 0.25 : 1.0,
  dustDimLevel: 0.42,

  // 3D Ring Orientation & Spin (pure Z axis — tuned dreamy 4s drop & gentle spin)
  // ringRestOwnAxis = 1.57 (90 deg) rotates the ring shank from vertical to horizontal!
  ringSpinAxis: 'Z',           // 'Z' | 'X' | 'Y' | 'Flower'
  ringRotX: 1.48,
  ringRotY: 0.0,
  ringRotZ: 0.0,
  ringEntrySpins: 0.9,
  ringIdleSpin: 0.28,
  ringRestOwnAxis: 1.57,
  ringFloatAmp: 0.035,

  // 3D Ring Shaders (desktop keeps exact tuned defaults; mobile starts with fast defaults, live-tunable in Debug!)
  goldTint: '#e0c01f',
  goldMetalness: 1.0,
  goldRoughness: 0.0,
  goldEnvBoost: 0.55,
  goldClearcoat: 0.0,
  diamondMetalness: isMobileDevice ? 1.0 : 0.24,
  diamondColorBoost: isMobileDevice ? 1.2 : 1.0,
  diamondClearcoat: 1.0,
  diamondIOR: isMobileDevice ? 2.417 : 1.44,
  diamondTransmission: isMobileDevice ? 0.0 : 1.0,
  diamondRoughness: 0.0,
  diamondThickness: isMobileDevice ? 1.2 : 2.35,
  diamondDispersion: isMobileDevice ? 0.0 : 1.08,
  diamondEnvBoost: isMobileDevice ? 6.0 : 5.0,
  diamondSparkleGlow: isMobileDevice ? 0.14 : 0.0,
  transmissionResScale: isMobileDevice ? 0.3 : 0.75,
  studioExposure: 1.36,
  keyLightIntensity: 3.5,
  rimLightIntensity: 3.7,
  glintLightIntensity: 12.6,
  glintSpeed: 2.35,

  // Logo Animation (logo.glb — 1 GPU draw call, unified V + right butterfly wing)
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
  baseSize: 1.35,
  alphaMult: 2.15,
  glowBoost: 2.0,
  additiveBlending: true,
  pixelRatio: initialPixelRatio,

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
  autoRotateSpeed: 0.38,
  cameraFov: 45,
  showBottomHud: true,
};

const config = { ...DEFAULTS };

// Renderer: MSAA on desktop; mobile skips MSAA & secondary transmission FBO for smooth 60 FPS
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isMobileDevice,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(config.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = config.studioExposure;
renderer.transmissionResolutionScale = config.transmissionResScale;

const scene = new THREE.Scene();

// Subtle inverse mouse-parallax rig (never fights OrbitControls)
const parallaxRig = new THREE.Group();
scene.add(parallaxRig);

// Studio jewelry lighting & PMREM environment reflections
const studioLighting = createJewelryStudioLighting(renderer, scene, config, isMobileDevice);

function getResponsiveFraming(width, height) {
  const aspect = width / Math.max(1, height);
  const tanHalfV = Math.tan(THREE.MathUtils.degToRad(config.cameraFov * 0.5));
  const desktopZ = 8.6;

  // On portrait/narrow screens, pull camera back so 5.2-unit logo & 3.55-unit ring fit with generous margins
  const desiredHorizSpan = aspect < 0.75 ? 6.6 : 6.2;
  const zForWidth = (desiredHorizSpan * 0.5) / (tanHalfV * Math.max(aspect, 0.36));
  const cameraZ = Math.max(desktopZ, Math.min(zForWidth, 16.2));

  // Ensure the 3D ring ALWAYS starts cleanly above the top edge even on tall 20:9 phone displays
  const visibleHalfH = cameraZ * tanHalfV;
  const ringStartY = Math.max(config.ringStartY, visibleHalfH + 2.4);

  // Subtle particle size lift when camera is further back on portrait phones
  const particleSizeScale = cameraZ > desktopZ ? Math.min(1.22, Math.sqrt(cameraZ / desktopZ) * 0.92) : 1.0;

  return { aspect, cameraZ, ringStartY, particleSizeScale };
}

let responsiveFrame = getResponsiveFraming(window.innerWidth, window.innerHeight);

const camera = new THREE.PerspectiveCamera(
  config.cameraFov,
  responsiveFrame.aspect,
  0.1,
  60
);
camera.position.set(0, 0.18, responsiveFrame.cameraZ);
camera.lookAt(0, 0, 0);

// =========================================================================
// 1. Logo Particle System (logo.glb)
// =========================================================================
const logoUniforms = {
  uTime: { value: 0 },
  uPixelRatio: { value: config.pixelRatio },
  uBaseSize: { value: config.baseSize * responsiveFrame.particleSizeScale },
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
  uDustDim: { value: 1.0 },
  uDustKeepRatio: { value: config.dustKeepRatio },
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
parallaxRig.add(logoPoints);

// =========================================================================
// 2. Real 3D Rose Gold & Diamond Ring (public/models/ring.glb)
// =========================================================================
let ringController = null;
let ringIdleSpinAccum = 0;

// Direct mouse/touch quaternion drag state — rotates ONLY the 3D Ring itself!
const dragState = {
  active: false,
  pointerId: null,
  lastX: 0,
  lastY: 0,
  velX: 0,
  velY: 0,
  releaseElapsed: 0,
  hasUserRotated: false,
  returnAligned: false,
};
const WORLD_X = new THREE.Vector3(1, 0, 0);
const WORLD_Y = new THREE.Vector3(0, 1, 0);
const IDENTITY_QUAT = new THREE.Quaternion();
const qStepX = new THREE.Quaternion();
const qStepY = new THREE.Quaternion();
const qWorldNow = new THREE.Quaternion();
const qTargetPivot = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const flowerDirVec = new THREE.Vector3();

function resetRingUserRotation() {
  dragState.active = false;
  dragState.pointerId = null;
  dragState.velX = 0;
  dragState.velY = 0;
  dragState.releaseElapsed = 0;
  dragState.hasUserRotated = false;
  dragState.returnAligned = false;
  if (ringController) {
    ringController.ringDragGroup.quaternion.identity();
  }
}

function updateRingTransform(dropProgress, elapsed) {
  if (!ringController) return;
  const { ringDropGroup, ringPivot, ringSpinNode } = ringController;

  if (dropProgress <= 0.001) {
    ringDropGroup.visible = false;
    canvas.classList.remove('can-drag-ring', 'is-dragging-ring');
    return;
  }

  ringDropGroup.visible = true;
  if (dropProgress > 0.25) {
    canvas.classList.add('can-drag-ring');
  } else {
    canvas.classList.remove('can-drag-ring', 'is-dragging-ring');
  }

  const dropEased = easeDropSettle(dropProgress);
  const spinEased = easeOutQuint(dropProgress);
  const landed = clamp01((dropProgress - 0.84) / 0.16);

  // Smooth descent from top (responsive startY above viewport) to center (0) + subtle float
  const floatY = Math.sin(elapsed * 1.15) * config.ringFloatAmp * landed;
  ringDropGroup.position.set(
    0,
    THREE.MathUtils.lerp(responsiveFrame.ringStartY, 0, dropEased) + floatY,
    0
  );

  // Graceful scale-in as the ring drops into the focal plane
  const scaleMod = THREE.MathUtils.lerp(0.84, 1.0, Math.min(1, dropEased));
  ringDropGroup.scale.setScalar(config.ringScale * scaleMod);

  // Fast spin during drop -> decelerates smoothly into landing pose -> very slow continuous spin
  const totalSpin = (1 - spinEased) * (-Math.PI * 2 * config.ringEntrySpins) + ringIdleSpinAccum;

  const axis = config.ringSpinAxis;
  ringPivot.rotation.set(
    config.ringRotX + (axis === 'X' ? totalSpin : 0),
    config.ringRotY + (axis === 'Y' ? totalSpin : 0),
    config.ringRotZ + (axis === 'Z' ? totalSpin : 0)
  );
  ringSpinNode.rotation.set(
    0,
    config.ringRestOwnAxis + (axis === 'Flower' ? totalSpin : 0),
    0
  );
}

// =========================================================================
// 3. Cinematic Sequence State Machine:
//    'forming' -> 'holding' (2.7s) -> 'dispersing' -> 'ring' (drops from top)
// =========================================================================
const state = {
  phase: 'forming',
  autoSequence: config.autoSequence,
  manualOverride: false,
  logoLoaded: false,
  ringLoaded: false,

  logoTimeline: 0,
  holdElapsed: 0,

  disperseCurrent: 0,
  disperseTarget: 0,

  ringDropCurrent: 0,
  ringDropTarget: 0,

  targetPalette: {
    primary: initialPalette.primary.clone(),
    secondary: initialPalette.secondary.clone(),
    accent: initialPalette.accent.clone(),
    body: initialPalette.body.clone(),
  },
};

function updateTelemetryBadge() {
  if (perfCountEl) {
    perfCountEl.textContent = `${Math.round(config.logoParticleCount / 1000)}k GPU pts`;
  }
  if (perfDrawEl) {
    const ringShown = ringController && ringController.ringDropGroup.visible;
    perfDrawEl.textContent = ringShown ? '3D Ring + Dust' : '1 draw call';
  }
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
}

function updateBottomSliderFromState() {
  if (!sliderEl) return;
  const combined =
    state.logoTimeline * 0.45 +
    state.disperseCurrent * 0.27 +
    state.ringDropCurrent * 0.28;
  sliderEl.value = clamp01(combined).toFixed(3);
}

function replayFullSequence() {
  state.manualOverride = false;
  state.autoSequence = config.autoSequence;
  state.phase = 'forming';
  state.logoTimeline = 0;
  state.holdElapsed = 0;
  state.disperseCurrent = 0;
  state.disperseTarget = 0;
  state.ringDropCurrent = 0;
  state.ringDropTarget = 0;
  ringIdleSpinAccum = 0;
  resetRingUserRotation();

  config.logoDisperseProgress = 0;
  config.ringDropProgress = 0;
  logoUniforms.uDisperse.value = 0;
  logoUniforms.uDustDim.value = 1.0;
  logoPoints.visible = true;

  applyLogoTimelineToStages(0);
  updateRingTransform(0, logoUniforms.uTime.value);
  setActiveStateButton('logo');
  updateBottomSliderFromState();
  updateTelemetryBadge();
}

function replayRingDropOnly() {
  state.manualOverride = false;
  state.autoSequence = false;
  state.phase = 'ring';
  state.logoTimeline = 1;
  applyLogoTimelineToStages(1);
  state.disperseCurrent = 1;
  state.disperseTarget = 1;
  logoUniforms.uDisperse.value = 1;
  config.logoDisperseProgress = 1;

  state.ringDropCurrent = 0;
  state.ringDropTarget = 1;
  ringIdleSpinAccum = 0;
  resetRingUserRotation();
  config.ringDropProgress = 0;
  setActiveStateButton('ring');
}

function jumpToStage(stage) {
  state.manualOverride = false;
  state.autoSequence = false;

  if (stage === 'logo') {
    logoPoints.visible = true;
    state.phase = 'holding';
    state.logoTimeline = 1;
    state.holdElapsed = 0;
    state.disperseTarget = 0;
    state.ringDropTarget = 0;
    applyLogoTimelineToStages(1);
    setActiveStateButton('logo');
  } else if (stage === 'disperse') {
    logoPoints.visible = true;
    state.phase = 'dispersing';
    state.logoTimeline = 1;
    state.disperseTarget = 1;
    state.ringDropTarget = 0;
    applyLogoTimelineToStages(1);
    setActiveStateButton('disperse');
  } else if (stage === 'ring') {
    replayRingDropOnly();
    return;
  }
}

function scrubMasterSlider(val) {
  const v = clamp01(val);
  state.manualOverride = true;
  state.autoSequence = false;

  const logoT = clamp01(v / 0.45);
  const dispT = clamp01((v - 0.45) / 0.27);
  const ringT = clamp01((v - 0.72) / 0.28);

  state.logoTimeline = logoT;
  applyLogoTimelineToStages(logoT);

  state.disperseCurrent = dispT;
  state.disperseTarget = dispT;
  config.logoDisperseProgress = Math.round(dispT * 1000) / 1000;
  logoUniforms.uDisperse.value = dispT;

  state.ringDropCurrent = ringT;
  state.ringDropTarget = ringT;
  config.ringDropProgress = Math.round(ringT * 1000) / 1000;
  logoUniforms.uDustDim.value = THREE.MathUtils.lerp(
    1.0,
    config.keepDispersedDust ? config.dustDimLevel : 0.0,
    ringT
  );
  logoPoints.visible = config.keepDispersedDust || ringT < 0.98;
  updateRingTransform(ringT, logoUniforms.uTime.value);

  if (ringT > 0.15) setActiveStateButton('ring');
  else if (dispT > 0.2) setActiveStateButton('disperse');
  else setActiveStateButton('logo');
  updateTelemetryBadge();
}

function setLogoManualStage(stage, val) {
  state.manualOverride = true;
  state.autoSequence = false;
  const v = clamp01(val);

  if (stage === 'sticks') {
    config.logoSticksProgress = v;
    logoUniforms.uSticksProgress.value = v;
  } else if (stage === 'right') {
    config.logoRightProgress = v;
    logoUniforms.uRightProgress.value = v;
  } else if (stage === 'arc') {
    config.logoArcProgress = v;
    logoUniforms.uArcProgress.value = v;
  } else if (stage === 'timeline') {
    state.logoTimeline = v;
    applyLogoTimelineToStages(v);
  } else if (stage === 'disperse') {
    state.disperseCurrent = v;
    state.disperseTarget = v;
    config.logoDisperseProgress = Math.round(v * 1000) / 1000;
    logoUniforms.uDisperse.value = v;
  } else if (stage === 'ringDrop') {
    state.ringDropCurrent = v;
    state.ringDropTarget = v;
    config.ringDropProgress = Math.round(v * 1000) / 1000;
    updateRingTransform(v, logoUniforms.uTime.value);
    updateTelemetryBadge();
  }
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
}

function rebuildLogoParticles(count = config.logoParticleCount) {
  config.logoParticleCount = count;
  if (!logoMeshData) return;
  const oldGeometry = logoGeometry;
  logoGeometry = createLogoParticleGeometry(logoMeshData, count, config.logoArcDensity);
  logoPoints.geometry = logoGeometry;
  oldGeometry.dispose();
  updateTelemetryBadge();
}

function resetCamera() {
  responsiveFrame = getResponsiveFraming(window.innerWidth, window.innerHeight);
  camera.position.set(0, 0.18, responsiveFrame.cameraZ);
  camera.lookAt(0, 0, 0);
}

// Load both GLB assets in parallel
loadLogoMeshData('./models/logo.glb')
  .then((data) => {
    logoMeshData = data;
    rebuildLogoParticles(config.logoParticleCount);
    state.logoLoaded = true;
    replayFullSequence();
  })
  .catch((err) => {
    console.error('Failed to load logo.glb:', err);
  });

loadRingModel('./models/ring.glb', config, isMobileDevice)
  .then((ctrl) => {
    ringController = ctrl;
    parallaxRig.add(ringController.ringDropGroup);

    // Pre-compile ring PBR shaders & upload textures while hidden off-screen
    // so there is ZERO frame hitch when the ring starts dropping!
    ringController.ringDropGroup.position.set(0, 999, 0);
    ringController.ringDropGroup.visible = true;
    renderer.compile(scene, camera);
    ringController.ringDropGroup.visible = false;

    state.ringLoaded = true;
    if (state.ringDropCurrent > 0.001) {
      updateRingTransform(state.ringDropCurrent, logoUniforms.uTime.value);
    }
    updateTelemetryBadge();
  })
  .catch((err) => {
    console.error('Failed to load ring.glb:', err);
  });

updateTelemetryBadge();

// Bottom HUD event bindings
stateButtons.forEach((btn) => {
  btn.addEventListener('click', () => jumpToStage(btn.dataset.state));
});

replayBtn?.addEventListener('click', replayFullSequence);

sliderEl?.addEventListener('input', (e) => {
  scrubMasterSlider(parseFloat(e.target.value));
});

swatchButtons.forEach((btn) => {
  btn.addEventListener('click', () => applyPalette(btn.dataset.palette));
});

window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  if (e.code === 'Space') {
    e.preventDefault();
    replayFullSequence();
  }
});

// --- 3D Pointer Interaction & Ring-Only Drag Rotation ---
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

function canRotateRingNow() {
  return Boolean(ringController && state.ringDropCurrent > 0.25);
}

canvas.addEventListener('pointerdown', (e) => {
  updatePointer(e.clientX, e.clientY);
  if (!canRotateRingNow() || dragState.active) return;

  dragState.active = true;
  dragState.pointerId = e.pointerId;
  dragState.lastX = e.clientX;
  dragState.lastY = e.clientY;
  dragState.velX = 0;
  dragState.velY = 0;
  dragState.releaseElapsed = 0;
  dragState.hasUserRotated = true;
  dragState.returnAligned = false;
  canvas.classList.add('is-dragging-ring');
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Ignore if synthetic event
  }
});

window.addEventListener('pointermove', (e) => {
  updatePointer(e.clientX, e.clientY);

  if (dragState.active && e.pointerId === dragState.pointerId && canRotateRingNow()) {
    const dx = e.clientX - dragState.lastX;
    const dy = e.clientY - dragState.lastY;
    dragState.lastX = e.clientX;
    dragState.lastY = e.clientY;

    const sensitivity = isMobileDevice ? 0.0085 : 0.0065;
    dragState.velY = dx * sensitivity;
    dragState.velX = dy * sensitivity;
  }
});

function endRingDrag(e) {
  if (!dragState.active || (e && e.pointerId !== dragState.pointerId)) return;
  dragState.active = false;
  dragState.pointerId = null;
  dragState.releaseElapsed = 0;
  canvas.classList.remove('is-dragging-ring');
}

window.addEventListener('pointerup', endRingDrag);
window.addEventListener('pointercancel', endRingDrag);

window.addEventListener('pointerleave', () => {
  pointerInside = false;
});

// --- Resize Handling ---
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  responsiveFrame = getResponsiveFraming(w, h);

  camera.aspect = responsiveFrame.aspect;
  camera.updateProjectionMatrix();
  camera.position.set(0, 0.18, responsiveFrame.cameraZ);
  camera.lookAt(0, 0, 0);

  renderer.setPixelRatio(config.pixelRatio);
  renderer.setSize(w, h);
  logoUniforms.uPixelRatio.value = config.pixelRatio;
  logoUniforms.uBaseSize.value = config.baseSize * responsiveFrame.particleSizeScale;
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

  const elapsed = logoUniforms.uTime.value + dt;
  logoUniforms.uTime.value = elapsed;

  // --- Advance Cinematic Sequence ---
  if (!state.manualOverride && state.logoLoaded) {
    if (state.phase === 'forming') {
      const { total } = getLogoTimingProfile();
      state.logoTimeline = clamp01(state.logoTimeline + (dt * config.logoSpeed) / total);
      applyLogoTimelineToStages(state.logoTimeline);
      if (state.logoTimeline >= 1) {
        state.phase = 'holding';
        state.holdElapsed = 0;
      }
    } else if (state.phase === 'holding' && state.autoSequence) {
      state.holdElapsed += dt;
      if (state.holdElapsed >= config.logoHoldSec) {
        state.phase = 'dispersing';
        state.disperseTarget = 1;
        setActiveStateButton('disperse');
      }
    } else if (state.phase === 'dispersing' && state.autoSequence) {
      if (state.disperseCurrent >= config.ringDropAtDisperse) {
        state.phase = 'ring';
        state.ringDropTarget = 1;
        setActiveStateButton('ring');
      }
    }

    // Smoothly ease logo disperse
    const dispRate = state.disperseTarget > state.disperseCurrent ? config.logoDisperseSpeed : 1.8;
    state.disperseCurrent +=
      (state.disperseTarget - state.disperseCurrent) * (1 - Math.exp(-dispRate * dt));
    if (Math.abs(state.disperseTarget - state.disperseCurrent) < 0.0008) {
      state.disperseCurrent = state.disperseTarget;
    }
    logoUniforms.uDisperse.value = state.disperseCurrent;
    config.logoDisperseProgress = Math.round(state.disperseCurrent * 1000) / 1000;

    // Advance 3D Ring drop progress linearly (silky ease applied in updateRingTransform)
    if (state.ringDropTarget > state.ringDropCurrent) {
      state.ringDropCurrent = clamp01(
        state.ringDropCurrent + dt / Math.max(0.25, config.ringDropDuration)
      );
    } else if (state.ringDropTarget < state.ringDropCurrent) {
      state.ringDropCurrent = clamp01(state.ringDropCurrent - dt * 2.2);
    }
    config.ringDropProgress = Math.round(state.ringDropCurrent * 1000) / 1000;

    // Gently dim dispersed stardust behind the gleaming 3D ring (keeps ~25% motes on mobile!)
    const dustTargetDim = config.keepDispersedDust ? config.dustDimLevel : 0.0;
    logoUniforms.uDustDim.value = THREE.MathUtils.lerp(
      1.0,
      dustTargetDim,
      state.ringDropCurrent
    );
    logoPoints.visible = config.keepDispersedDust || state.ringDropCurrent < 0.98;

    updateBottomSliderFromState();
  }

  // Apply smooth world-axis drag rotation + inertia, then smoothly slerp back to original horizontal pose!
  let idleSpinResumeWeight = 1.0;
  if (ringController && state.ringDropCurrent > 0.25) {
    const q = ringController.ringDragGroup.quaternion;

    if (dragState.active) {
      idleSpinResumeWeight = 0.0;
      if (Math.abs(dragState.velY) > 0.00005 || Math.abs(dragState.velX) > 0.00005) {
        qStepY.setFromAxisAngle(WORLD_Y, dragState.velY);
        qStepX.setFromAxisAngle(WORLD_X, dragState.velX);
        q.premultiply(qStepY).premultiply(qStepX).normalize();
        dragState.velX *= 0.25;
        dragState.velY *= 0.25;
      }
    } else if (dragState.hasUserRotated) {
      dragState.releaseElapsed += dt;

      // Brief velvet inertia coast before smoothly returning to horizontal
      if (Math.abs(dragState.velY) > 0.00005 || Math.abs(dragState.velX) > 0.00005) {
        qStepY.setFromAxisAngle(WORLD_Y, dragState.velY);
        qStepX.setFromAxisAngle(WORLD_X, dragState.velX);
        q.premultiply(qStepY).premultiply(qStepX).normalize();
        const decay = Math.exp(-5.8 * dt);
        dragState.velX *= decay;
        dragState.velY *= decay;
      }

      if (dragState.releaseElapsed > 0.55) {
        // Once coast finishes, align the horizontal turntable angle (Z) to whichever side
        // the user left facing them (e.g., flower face forward -> stays flower face forward!),
        // compensating ringDragGroup with zero visual jump so slerp only levels the tilt.
        if (!dragState.returnAligned && config.ringSpinAxis === 'Z') {
          dragState.returnAligned = true;
          const { ringPivot } = ringController;
          qWorldNow.copy(q).multiply(ringPivot.quaternion);
          flowerDirVec.set(0, 1, 0).applyQuaternion(qWorldNow);

          if (Math.hypot(flowerDirVec.x, flowerDirVec.z) > 0.08) {
            const targetSpinZ = Math.atan2(-flowerDirVec.x, flowerDirVec.z);
            const entryOffsetZ =
              (1 - easeOutQuint(state.ringDropCurrent)) * (-Math.PI * 2 * config.ringEntrySpins);
            ringIdleSpinAccum = targetSpinZ - config.ringRotZ - entryOffsetZ;

            tmpEuler.set(config.ringRotX, config.ringRotY, targetSpinZ, 'XYZ');
            qTargetPivot.setFromEuler(tmpEuler);
            ringPivot.quaternion.copy(qTargetPivot);
            // Preserve exact visual orientation: q_new * qTargetPivot === qWorldNow
            q.copy(qWorldNow).multiply(qTargetPivot.clone().invert()).normalize();
          }
        }

        // Smooth geodesic slerp removes only tilt/roll, leveling horizontally on that exact side
        const returnLerp = 1 - Math.exp(-3.4 * dt);
        q.slerp(IDENTITY_QUAT, returnLerp);
        const currentAngleOff = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
        if (currentAngleOff < 0.004) {
          q.identity();
          dragState.hasUserRotated = false;
          dragState.returnAligned = false;
        }
        idleSpinResumeWeight = clamp01(1 - currentAngleOff / 0.45);
      } else {
        idleSpinResumeWeight = 0.0;
      }
    }
  }

  // Smoothly blend into very slow continuous spin as the ring finishes settling (pauses during user drag)
  if (state.ringDropCurrent > 0.78) {
    const settleWeight = clamp01((state.ringDropCurrent - 0.78) / 0.22);
    const smoothWeight = settleWeight * settleWeight * (3 - 2 * settleWeight);
    ringIdleSpinAccum += dt * config.ringIdleSpin * smoothWeight * idleSpinResumeWeight;
  }
  updateRingTransform(state.ringDropCurrent, elapsed);
  studioLighting.update(elapsed, config.glintSpeed);

  // Smoothly interpolate active color palette
  const colorLerp = 1 - Math.exp(-4.5 * dt);
  logoUniforms.uColorPrimary.value.lerp(state.targetPalette.primary, colorLerp);
  logoUniforms.uColorSecondary.value.lerp(state.targetPalette.secondary, colorLerp);
  logoUniforms.uColorAccent.value.lerp(state.targetPalette.accent, colorLerp);
  logoUniforms.uColorBody.value.lerp(state.targetPalette.body, colorLerp);

  // Update 3D pointer repulsion in logo local space
  const pointerFresh = config.cursorEnabled && pointerInside && now - lastPointerMove < 1800;
  const targetActive = pointerFresh ? 1 : 0;
  logoUniforms.uMouseActive.value +=
    (targetActive - logoUniforms.uMouseActive.value) * (1 - Math.exp(-7.0 * dt));

  if (logoUniforms.uMouseActive.value > 0.01) {
    camera.getWorldDirection(planeNormal).negate();
    interactPlane.setFromNormalAndCoplanarPoint(planeNormal, scene.position);
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(interactPlane, hitWorld)) {
      hitLocal.copy(hitWorld);
      logoPoints.worldToLocal(hitLocal);
      logoUniforms.uMouse3D.value.lerp(hitLocal, 1 - Math.exp(-16.0 * dt));
    }
  }

  // Subtle inverse parallax tilt: cursor top-left -> scene tilts softly toward bottom-right
  const parallaxActive = config.mouseParallax && pointerInside && !dragState.active;
  const targetTiltY = parallaxActive ? -pointerNDC.x * config.mouseParallaxStrength : 0;
  const targetTiltX = parallaxActive ? pointerNDC.y * config.mouseParallaxStrength : 0;
  const tiltLerp = 1 - Math.exp(-3.0 * dt);
  parallaxRig.rotation.y += (targetTiltY - parallaxRig.rotation.y) * tiltLerp;
  parallaxRig.rotation.x += (targetTiltX - parallaxRig.rotation.x) * tiltLerp;

  renderer.render(scene, camera);

  fpsFrames++;
  if (now - fpsLastSample >= 500) {
    const fps = Math.round((fpsFrames * 1000) / (now - fpsLastSample));
    if (perfFpsEl) perfFpsEl.textContent = `${fps} FPS`;
    updateTelemetryBadge();
    fpsFrames = 0;
    fpsLastSample = now;
  }
}

requestAnimationFrame(animate);
