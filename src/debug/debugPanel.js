import GUI from 'lil-gui';
import * as THREE from 'three';

/**
 * Builds a complete, categorized lil-gui debug window wired to every visual,
 * physics, morph, logo sequence, noise/chaos, color, and camera parameter in real time.
 */
export function createDebugPanel({
  container,
  config,
  defaults,
  palettes,
  uniforms,
  logoUniforms,
  material,
  logoMaterial,
  particles,
  renderer,
  camera,
  controls,
  state,
  actions,
}) {
  const gui = new GUI({ title: 'Debug Settings', width: 298, container });
  gui.domElement.classList.add('butterfly-debug-gui');

  const syncable = {};

  // --- 0. Logo Animation (logo.glb) ---
  const fLogo = gui.addFolder('Logo Animation (logo.glb)');

  syncable.sceneMode = fLogo
    .add(config, 'sceneMode', {
      'Logo Sequence (logo.glb)': 'logo',
      'Butterfly → Ring': 'butterfly',
    })
    .name('Scene Mode')
    .onChange((mode) => actions.setSceneMode(mode));

  fLogo.add({ replayLogo: () => actions.replayLogoSequence() }, 'replayLogo').name('▶ Replay Logo');

  syncable.logoAutoPlay = fLogo
    .add(config, 'logoAutoPlay')
    .name('Auto Play')
    .onChange((v) => {
      state.logoAutoPlay = v;
    });

  syncable.logoTimeline = fLogo
    .add(config, 'logoTimeline', 0, 1, 0.002)
    .name('Timeline (0..1)')
    .listen()
    .onChange((t) => actions.scrubLogoTimeline(t));

  fLogo.add(config, 'logoSpeed', 0.2, 2.5, 0.05).name('Playback Speed');
  fLogo.add(config, 'logoStageDelay', 0.2, 3.5, 0.05).name('Stage Delay (s)');
  fLogo.add(config, 'logoSticksSpeed', 0.25, 3.0, 0.05).name('Sticks Launch Speed');
  fLogo.add(config, 'logoRightSpeed', 0.25, 3.0, 0.05).name('Butterfly Launch Speed');
  fLogo.add(config, 'logoArcSpeed', 0.25, 3.0, 0.05).name('Arc Launch Speed');

  syncable.logoSticksProgress = fLogo
    .add(config, 'logoSticksProgress', 0, 1, 0.005)
    .name('1. Left Sticks')
    .listen()
    .onChange((v) => actions.setLogoManualStage('sticks', v));

  fLogo
    .add(config, 'logoSticksScatter', 0.2, 4.5, 0.05)
    .name('Sticks Scatter')
    .onChange((v) => {
      logoUniforms.uSticksScatter.value = v;
    });

  fLogo
    .add(config, 'logoSticksSize', 0.3, 2.0, 0.05)
    .name('Sticks Pt Size')
    .onChange((v) => {
      logoUniforms.uSticksSizeMult.value = v;
    });

  syncable.logoRightProgress = fLogo
    .add(config, 'logoRightProgress', 0, 1, 0.005)
    .name('2. Butterfly (Right)')
    .listen()
    .onChange((v) => actions.setLogoManualStage('right', v));

  const syncFlyOffset = () => {
    logoUniforms.uButterflyFlyOffset.value.set(
      config.logoFlyFromX,
      config.logoFlyFromY,
      config.logoFlyFromZ
    );
  };
  fLogo.add(config, 'logoFlyFromX', -4.0, 8.0, 0.1).name('Fly From X').onChange(syncFlyOffset);
  fLogo.add(config, 'logoFlyFromY', -4.0, 4.0, 0.1).name('Fly From Y').onChange(syncFlyOffset);
  fLogo.add(config, 'logoFlyFromZ', -4.0, 4.0, 0.1).name('Fly From Z').onChange(syncFlyOffset);

  syncable.logoArcProgress = fLogo
    .add(config, 'logoArcProgress', 0, 1, 0.005)
    .name('3. Arc (Left → Right)')
    .listen()
    .onChange((v) => actions.setLogoManualStage('arc', v));

  fLogo
    .add(config, 'logoArcFeather', 0.02, 0.4, 0.01)
    .name('Arc Sweep Glow')
    .onChange((v) => {
      logoUniforms.uArcFeather.value = v;
    });

  fLogo
    .add(config, 'logoArcFlyFromX', -5.0, 5.0, 0.1)
    .name('Arc Offset X')
    .onChange((v) => {
      logoUniforms.uArcFlyFromX.value = v;
    });

  fLogo
    .add(config, 'logoArcDensity', 0.2, 2.0, 0.05)
    .name('Arc Density')
    .onChange(() => actions.rebuildLogoParticles(config.logoParticleCount));

  // Post-animation Disperse option
  fLogo.add(config, 'logoAutoDisperse').name('Auto Disperse After');
  fLogo.add(config, 'logoDisperseHold', 0.0, 10.0, 0.1).name('Disperse Hold (s)');
  fLogo.add(config, 'logoDisperseSpeed', 0.2, 2.5, 0.05).name('Disperse Speed');
  fLogo
    .add(config, 'logoDisperseProgress', 0, 1, 0.005)
    .name('Disperse Progress')
    .listen()
    .onChange((v) => actions.setLogoDisperseProgress(v));
  fLogo
    .add({ disperseLogo: () => actions.triggerLogoDisperse() }, 'disperseLogo')
    .name('✦ Disperse Logo');

  // Noise & Chaos controls
  fLogo
    .add(config, 'logoNoiseStrength', 0.0, 3.5, 0.05)
    .name('Noise Chaos')
    .onChange((v) => {
      logoUniforms.uNoiseStrength.value = v;
    });

  fLogo
    .add(config, 'logoNoiseScale', 0.2, 2.5, 0.02)
    .name('Noise Scale')
    .onChange((v) => {
      logoUniforms.uNoiseScale.value = v;
    });

  fLogo
    .add(config, 'logoNoiseSpeed', 0.0, 1.5, 0.02)
    .name('Noise Speed')
    .onChange((v) => {
      logoUniforms.uNoiseSpeed.value = v;
    });

  fLogo
    .add(config, 'logoIdleDrift', 0.0, 0.25, 0.005)
    .name('Idle Dust Drift')
    .onChange((v) => {
      logoUniforms.uIdleDrift.value = v;
    });

  fLogo
    .add(config, 'logoSettleNoise', 0.0, 0.12, 0.002)
    .name('Settle Micro-Noise')
    .onChange((v) => {
      logoUniforms.uSettleNoise.value = v;
    });

  fLogo
    .add(config, 'logoSparkleIntensity', 0.0, 2.0, 0.05)
    .name('Sparkle Glint')
    .onChange((v) => {
      logoUniforms.uSparkleIntensity.value = v;
    });

  fLogo
    .add(config, 'logoScale', 0.5, 1.8, 0.02)
    .name('Logo Scale')
    .onChange((v) => {
      logoUniforms.uLogoScale.value = v;
    });

  syncable.logoParticleCount = fLogo
    .add(config, 'logoParticleCount', [25000, 40000, 54000, 75000, 100000])
    .name('Logo Particles')
    .onChange((val) => actions.rebuildLogoParticles(Number(val)));

  fLogo
    .add(config, 'logoAutoRotate')
    .name('Logo Auto Rotate')
    .onChange(() => actions.syncAutoRotate());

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
      logoUniforms.uBaseSize.value = v;
    });

  syncable.alphaMult = fParticles
    .add(config, 'alphaMult', 0.2, 2.5, 0.05)
    .name('Brightness')
    .onChange((v) => {
      uniforms.uAlphaMult.value = v;
      logoUniforms.uAlphaMult.value = v;
    });

  syncable.glowBoost = fParticles
    .add(config, 'glowBoost', 0.0, 2.0, 0.05)
    .name('Flight Glow')
    .onChange((v) => {
      uniforms.uGlowBoost.value = v;
      logoUniforms.uGlowBoost.value = v;
    });

  syncable.additiveBlending = fParticles
    .add(config, 'additiveBlending')
    .name('Additive Blend')
    .onChange((useAdditive) => {
      const mode = useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
      [material, logoMaterial].forEach((m) => {
        m.blending = mode;
        m.needsUpdate = true;
      });
    });

  syncable.pixelRatio = fParticles
    .add(config, 'pixelRatio', 0.5, 2.0, 0.25)
    .name('Pixel Ratio')
    .onChange((pr) => {
      renderer.setPixelRatio(pr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uPixelRatio.value = pr;
      logoUniforms.uPixelRatio.value = pr;
    });
  fParticles.close();

  // --- 2. Morph & Sequence (Butterfly -> Ring) ---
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
      if (config.sceneMode !== 'butterfly') actions.setSceneMode('butterfly');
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
      if (config.sceneMode !== 'butterfly') actions.setSceneMode('butterfly');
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
  fMorph.add(morphActions, 'replay').name('▶ Replay Butterfly→Ring');
  fMorph.add(morphActions, 'butterfly').name('Morph → Butterfly');
  fMorph.add(morphActions, 'ring').name('Morph → Ring');
  fMorph.add(morphActions, 'disperse').name('Disperse Cloud');
  fMorph.close();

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
      logoUniforms.uColorPrimary.value.set(hex);
    });

  syncable.colorSecondary = fColors
    .addColor(config, 'colorSecondary')
    .name('Secondary')
    .onChange((hex) => {
      state.targetPalette.secondary.set(hex);
      uniforms.uColorSecondary.value.set(hex);
      logoUniforms.uColorSecondary.value.set(hex);
    });

  syncable.colorAccent = fColors
    .addColor(config, 'colorAccent')
    .name('Accent / Sparkles')
    .onChange((hex) => {
      state.targetPalette.accent.set(hex);
      uniforms.uColorAccent.value.set(hex);
      logoUniforms.uColorAccent.value.set(hex);
    });

  syncable.colorBody = fColors
    .addColor(config, 'colorBody')
    .name('Body')
    .onChange((hex) => {
      state.targetPalette.body.set(hex);
      uniforms.uColorBody.value.set(hex);
      logoUniforms.uColorBody.value.set(hex);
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
      logoUniforms.uShimmerSpeed.value = v;
    });
  fColors.close();

  // --- 6. Interaction & Camera ---
  const fCam = gui.addFolder('Interaction & Camera');
  fCam.add(config, 'mouseParallax').name('Mouse Parallax Tilt');
  fCam.add(config, 'mouseParallaxStrength', 0.0, 0.3, 0.005).name('Tilt Strength');
  fCam.add(config, 'cursorEnabled').name('Cursor Repulsion');

  fCam
    .add(config, 'cursorRadius', 0.4, 3.5, 0.05)
    .name('Cursor Radius')
    .onChange((v) => {
      uniforms.uMouseRadius.value = v;
      logoUniforms.uMouseRadius.value = v;
    });

  fCam
    .add(config, 'cursorStrength', 0.0, 2.5, 0.05)
    .name('Cursor Strength')
    .onChange((v) => {
      uniforms.uMouseStrength.value = v;
      logoUniforms.uMouseStrength.value = v;
    });

  fCam
    .add(config, 'autoRotate')
    .name('Auto Rotate')
    .onChange(() => actions.syncAutoRotate());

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
        console.log('Current settings:', JSON.stringify(config, null, 2));
      }
    },
    resetDefaults: () => {
      const prevCount = config.particleCount;
      const prevLogoCount = config.logoParticleCount;
      const prevArcDensity = config.logoArcDensity;
      Object.assign(config, defaults);

      if (config.particleCount !== prevCount) {
        actions.rebuildParticles(config.particleCount);
      }
      if (
        config.logoParticleCount !== prevLogoCount ||
        config.logoArcDensity !== prevArcDensity
      ) {
        actions.rebuildLogoParticles(config.logoParticleCount);
      }

      uniforms.uBaseSize.value = config.baseSize;
      logoUniforms.uBaseSize.value = config.baseSize;

      uniforms.uAlphaMult.value = config.alphaMult;
      logoUniforms.uAlphaMult.value = config.alphaMult;

      uniforms.uGlowBoost.value = config.glowBoost;
      logoUniforms.uGlowBoost.value = config.glowBoost;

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

      logoUniforms.uSticksScatter.value = config.logoSticksScatter;
      logoUniforms.uSticksSizeMult.value = config.logoSticksSize;
      logoUniforms.uButterflyFlyOffset.value.set(
        config.logoFlyFromX,
        config.logoFlyFromY,
        config.logoFlyFromZ
      );
      logoUniforms.uArcFeather.value = config.logoArcFeather;
      logoUniforms.uArcFlyFromX.value = config.logoArcFlyFromX;
      logoUniforms.uDisperse.value = 0;
      logoUniforms.uNoiseStrength.value = config.logoNoiseStrength;
      logoUniforms.uNoiseScale.value = config.logoNoiseScale;
      logoUniforms.uNoiseSpeed.value = config.logoNoiseSpeed;
      logoUniforms.uIdleDrift.value = config.logoIdleDrift;
      logoUniforms.uSettleNoise.value = config.logoSettleNoise;
      logoUniforms.uSparkleIntensity.value = config.logoSparkleIntensity;
      logoUniforms.uLogoScale.value = config.logoScale;
      logoUniforms.uMouseRadius.value = config.cursorRadius;
      logoUniforms.uMouseStrength.value = config.cursorStrength;
      logoUniforms.uShimmerSpeed.value = config.shimmerSpeed;

      const blendMode = config.additiveBlending
        ? THREE.AdditiveBlending
        : THREE.NormalBlending;
      [material, logoMaterial].forEach((m) => {
        m.blending = blendMode;
        m.needsUpdate = true;
      });

      renderer.setPixelRatio(config.pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uPixelRatio.value = config.pixelRatio;
      logoUniforms.uPixelRatio.value = config.pixelRatio;

      particles.rotation.x = config.pitchX;
      controls.autoRotateSpeed = config.autoRotateSpeed;
      camera.fov = config.cameraFov;
      camera.updateProjectionMatrix();

      document.documentElement.style.setProperty('--bg-radial', config.bgCenter);
      document.documentElement.style.setProperty('--bg-deep', config.bgEdge);
      const hud = document.querySelector('.hud-bottom');
      if (hud) hud.style.display = config.showBottomHud ? '' : 'none';

      actions.applyPalette(config.palette);
      actions.setSceneMode(config.sceneMode);
      actions.resetCamera();
      if (config.sceneMode === 'logo') actions.replayLogoSequence();
      else actions.replaySequence();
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
