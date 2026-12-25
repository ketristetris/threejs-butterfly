import GUI from 'lil-gui';
import * as THREE from 'three';

/**
 * Builds a complete, categorized lil-gui debug window wired to every visual,
 * physics, morph, color, and camera parameter in real time.
 */
export function createDebugPanel({
  container,
  config,
  defaults,
  palettes,
  uniforms,
  material,
  particles,
  renderer,
  camera,
  controls,
  state,
  actions,
}) {
  const gui = new GUI({ title: 'Debug Settings', width: 292, container });
  gui.domElement.classList.add('butterfly-debug-gui');

  // Keep references to controllers that need visual refresh when HUD buttons/presets change
  const syncable = {};

  // --- 1. Particles ---
  const fParticles = gui.addFolder('Particles');
  syncable.particleCount = fParticles
    .add(config, 'particleCount', [12000, 25000, 40000, 54000, 75000, 100000])
    .name('Count')
    .onChange((val) => actions.rebuildParticles(Number(val)));

  syncable.baseSize = fParticles
    .add(config, 'baseSize', 0.3, 3.0, 0.05)
    .name('Point Size')
    .onChange((v) => {
      uniforms.uBaseSize.value = v;
    });

  syncable.alphaMult = fParticles
    .add(config, 'alphaMult', 0.2, 2.0, 0.05)
    .name('Brightness')
    .onChange((v) => {
      uniforms.uAlphaMult.value = v;
    });

  syncable.glowBoost = fParticles
    .add(config, 'glowBoost', 0.0, 1.5, 0.05)
    .name('Flight Glow')
    .onChange((v) => {
      uniforms.uGlowBoost.value = v;
    });

  syncable.additiveBlending = fParticles
    .add(config, 'additiveBlending')
    .name('Additive Blend')
    .onChange((useAdditive) => {
      material.blending = useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
      material.needsUpdate = true;
    });

  syncable.pixelRatio = fParticles
    .add(config, 'pixelRatio', 0.5, 2.0, 0.25)
    .name('Pixel Ratio')
    .onChange((pr) => {
      renderer.setPixelRatio(pr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uPixelRatio.value = pr;
    });

  // --- 2. Morph & Sequence ---
  const fMorph = gui.addFolder('Morph & Sequence');
  syncable.autoSequence = fMorph
    .add(config, 'autoSequence')
    .name('Auto Butterfly→Ring')
    .onChange((v) => {
      state.autoSequence = v;
    });

  syncable.assembleProgress = fMorph
    .add(config, 'assembleProgress', 0, 1, 0.005)
    .name('Assemble (Cloud→Form)')
    .listen()
    .onChange((v) => {
      state.manualScrub = true;
      state.autoSequence = false;
      state.assembleCurrent = v;
      state.assembleTarget = v;
      uniforms.uAssemble.value = v;
      actions.syncHudFromState();
    });

  syncable.ringProgress = fMorph
    .add(config, 'ringProgress', 0, 1, 0.005)
    .name('Ring Morph')
    .listen()
    .onChange((v) => {
      state.manualScrub = true;
      state.autoSequence = false;
      state.ringCurrent = v;
      state.ringTarget = v;
      uniforms.uRingMorph.value = v;
      actions.syncHudFromState();
    });

  fMorph.add(config, 'assembleSpeed', 0.2, 3.0, 0.05).name('Assemble Speed');
  fMorph.add(config, 'ringMorphSpeed', 0.2, 3.0, 0.05).name('Ring Morph Speed');
  fMorph.add(config, 'butterflyHoldSec', 0.5, 10.0, 0.1).name('Hold Time (s)');

  fMorph
    .add(config, 'swirlStrength', 0.0, 3.5, 0.05)
    .name('Vortex Swirl')
    .onChange((v) => {
      uniforms.uSwirlStrength.value = v;
    });

  fMorph
    .add(config, 'turbulence', 0.0, 2.5, 0.05)
    .name('Turbulence')
    .onChange((v) => {
      uniforms.uTurbulence.value = v;
    });

  const morphActions = {
    replay: () => actions.replaySequence(),
    butterfly: () => actions.transitionTo('butterfly'),
    ring: () => actions.transitionTo('ring'),
    disperse: () => actions.transitionTo('scatter'),
  };
  fMorph.add(morphActions, 'replay').name('▶ Replay Sequence');
  fMorph.add(morphActions, 'butterfly').name('Morph → Butterfly');
  fMorph.add(morphActions, 'ring').name('Morph → Ring');
  fMorph.add(morphActions, 'disperse').name('Disperse Cloud');

  // --- 3. Butterfly ---
  const fButterfly = gui.addFolder('Butterfly');
  fButterfly
    .add(config, 'flapSpeed', 0.0, 8.0, 0.05)
    .name('Flap Speed')
    .onChange((v) => {
      uniforms.uFlapSpeed.value = v;
    });

  fButterfly
    .add(config, 'flapAmp', 0.0, 1.4, 0.02)
    .name('Flap Amplitude')
    .onChange((v) => {
      uniforms.uFlapAmp.value = v;
    });

  fButterfly
    .add(config, 'hoverAmp', 0.0, 0.5, 0.01)
    .name('Hover Bob')
    .onChange((v) => {
      uniforms.uHoverAmp.value = v;
    });

  fButterfly
    .add(config, 'tipLag', 0.0, 1.2, 0.02)
    .name('Wingtip Flex Lag')
    .onChange((v) => {
      uniforms.uTipLag.value = v;
    });

  fButterfly
    .add(config, 'pitchX', -1.5, 1.5, 0.02)
    .name('Pitch X')
    .onChange((v) => {
      particles.rotation.x = v;
    });
  fButterfly.close();

  // --- 4. Ring ---
  const fRing = gui.addFolder('Ring');
  fRing
    .add(config, 'ringSpinSpeed', -2.0, 2.0, 0.02)
    .name('Spin Speed')
    .onChange((v) => {
      uniforms.uRingSpinSpeed.value = v;
    });

  fRing
    .add(config, 'ringTiltX', -1.5, 1.5, 0.02)
    .name('Tilt X')
    .onChange((v) => {
      uniforms.uRingTiltX.value = v;
    });

  fRing
    .add(config, 'ringTiltZ', -1.5, 1.5, 0.02)
    .name('Tilt Z')
    .onChange((v) => {
      uniforms.uRingTiltZ.value = v;
    });

  fRing
    .add(config, 'ringScale', 0.5, 1.8, 0.02)
    .name('Ring Scale')
    .onChange((v) => {
      uniforms.uRingScale.value = v;
    });

  fRing
    .add(config, 'ringWobble', 0.0, 0.5, 0.01)
    .name('Wobble')
    .onChange((v) => {
      uniforms.uRingWobble.value = v;
    });
  fRing.close();

  // --- 5. Colors & Background ---
  const fColors = gui.addFolder('Colors & Background');
  syncable.palette = fColors
    .add(config, 'palette', Object.keys(palettes))
    .name('Preset')
    .onChange((key) => actions.applyPalette(key));

  syncable.colorPrimary = fColors
    .addColor(config, 'colorPrimary')
    .name('Primary')
    .onChange((hex) => {
      state.targetPalette.primary.set(hex);
      uniforms.uColorPrimary.value.set(hex);
    });

  syncable.colorSecondary = fColors
    .addColor(config, 'colorSecondary')
    .name('Secondary')
    .onChange((hex) => {
      state.targetPalette.secondary.set(hex);
      uniforms.uColorSecondary.value.set(hex);
    });

  syncable.colorAccent = fColors
    .addColor(config, 'colorAccent')
    .name('Accent / Edges')
    .onChange((hex) => {
      state.targetPalette.accent.set(hex);
      uniforms.uColorAccent.value.set(hex);
    });

  syncable.colorBody = fColors
    .addColor(config, 'colorBody')
    .name('Body')
    .onChange((hex) => {
      state.targetPalette.body.set(hex);
      uniforms.uColorBody.value.set(hex);
    });

  syncable.bgCenter = fColors
    .addColor(config, 'bgCenter')
    .name('Bg Center')
    .onChange((hex) => {
      document.documentElement.style.setProperty('--bg-radial', hex);
    });

  syncable.bgEdge = fColors
    .addColor(config, 'bgEdge')
    .name('Bg Edge')
    .onChange((hex) => {
      document.documentElement.style.setProperty('--bg-deep', hex);
    });

  fColors
    .add(config, 'shimmerSpeed', 0.0, 5.0, 0.05)
    .name('Shimmer Speed')
    .onChange((v) => {
      uniforms.uShimmerSpeed.value = v;
    });
  fColors.close();

  // --- 6. Interaction & Camera ---
  const fCam = gui.addFolder('Interaction & Camera');
  fCam.add(config, 'cursorEnabled').name('Cursor Repulsion');

  fCam
    .add(config, 'cursorRadius', 0.4, 3.5, 0.05)
    .name('Cursor Radius')
    .onChange((v) => {
      uniforms.uMouseRadius.value = v;
    });

  fCam
    .add(config, 'cursorStrength', 0.0, 2.5, 0.05)
    .name('Cursor Strength')
    .onChange((v) => {
      uniforms.uMouseStrength.value = v;
    });

  fCam
    .add(config, 'autoRotate')
    .name('Auto Rotate')
    .onChange((v) => {
      controls.autoRotate = v;
    });

  fCam
    .add(config, 'autoRotateSpeed', -3.0, 3.0, 0.05)
    .name('Rotate Speed')
    .onChange((v) => {
      controls.autoRotateSpeed = v;
    });

  fCam
    .add(config, 'cameraFov', 25, 75, 1)
    .name('Camera FOV')
    .onChange((fov) => {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    });

  fCam.add({ resetCamera: () => actions.resetCamera() }, 'resetCamera').name('Reset Camera');
  fCam.close();

  // --- 7. Utilities ---
  const fUtils = gui.addFolder('Utilities');
  fUtils
    .add(config, 'showBottomHud')
    .name('Show Bottom HUD')
    .onChange((visible) => {
      const hud = document.querySelector('.hud-bottom');
      if (hud) hud.style.display = visible ? '' : 'none';
    });

  let copyBtnCtrl = null;
  const utilActions = {
    copyJson: async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(config, null, 2));
        if (copyBtnCtrl) {
          copyBtnCtrl.name('✓ Copied JSON!');
          setTimeout(() => copyBtnCtrl.name('Copy Settings JSON'), 1600);
        }
      } catch {
        console.log('Current Three.js Butterfly settings:', JSON.stringify(config, null, 2));
      }
    },
    resetDefaults: () => {
      const prevCount = config.particleCount;
      Object.assign(config, defaults);

      if (config.particleCount !== prevCount) {
        actions.rebuildParticles(config.particleCount);
      }

      uniforms.uBaseSize.value = config.baseSize;
      uniforms.uAlphaMult.value = config.alphaMult;
      uniforms.uGlowBoost.value = config.glowBoost;
      uniforms.uFlapSpeed.value = config.flapSpeed;
      uniforms.uFlapAmp.value = config.flapAmp;
      uniforms.uHoverAmp.value = config.hoverAmp;
      uniforms.uTipLag.value = config.tipLag;
      uniforms.uRingSpinSpeed.value = config.ringSpinSpeed;
      uniforms.uRingTiltX.value = config.ringTiltX;
      uniforms.uRingTiltZ.value = config.ringTiltZ;
      uniforms.uRingScale.value = config.ringScale;
      uniforms.uRingWobble.value = config.ringWobble;
      uniforms.uSwirlStrength.value = config.swirlStrength;
      uniforms.uTurbulence.value = config.turbulence;
      uniforms.uMouseRadius.value = config.cursorRadius;
      uniforms.uMouseStrength.value = config.cursorStrength;
      uniforms.uShimmerSpeed.value = config.shimmerSpeed;

      material.blending = config.additiveBlending
        ? THREE.AdditiveBlending
        : THREE.NormalBlending;
      material.needsUpdate = true;

      renderer.setPixelRatio(config.pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uPixelRatio.value = config.pixelRatio;

      particles.rotation.x = config.pitchX;
      controls.autoRotate = config.autoRotate;
      controls.autoRotateSpeed = config.autoRotateSpeed;
      camera.fov = config.cameraFov;
      camera.updateProjectionMatrix();

      document.documentElement.style.setProperty('--bg-radial', config.bgCenter);
      document.documentElement.style.setProperty('--bg-deep', config.bgEdge);
      const hud = document.querySelector('.hud-bottom');
      if (hud) hud.style.display = config.showBottomHud ? '' : 'none';

      actions.applyPalette(config.palette);
      actions.resetCamera();
      actions.replaySequence();
      refreshAll();
    },
  };

  copyBtnCtrl = fUtils.add(utilActions, 'copyJson').name('Copy Settings JSON');
  fUtils.add(utilActions, 'resetDefaults').name('↺ Reset All Defaults');
  fUtils.close();

  function refreshAll() {
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }

  return {
    gui,
    refreshAll,
    syncColors(palKey, pal) {
      config.palette = palKey;
      config.colorPrimary = `#${pal.primary.getHexString()}`;
      config.colorSecondary = `#${pal.secondary.getHexString()}`;
      config.colorAccent = `#${pal.accent.getHexString()}`;
      config.colorBody = `#${pal.body.getHexString()}`;
      syncable.palette?.updateDisplay();
      syncable.colorPrimary?.updateDisplay();
      syncable.colorSecondary?.updateDisplay();
      syncable.colorAccent?.updateDisplay();
      syncable.colorBody?.updateDisplay();
    },
  };
}
