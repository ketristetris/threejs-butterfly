import GUI from 'lil-gui';
import * as THREE from 'three';

/**
 * Clean, focused Debug Settings panel for the Logo -> Hold -> Disperse -> 3D Ring showcase,
 * including full 3D Ring Rotation, Own-Axis Spin, and Gold/Diamond PBR Shader controls.
 */
export function createDebugPanel({
  container,
  config,
  defaults,
  palettes,
  logoUniforms,
  logoMaterial,
  renderer,
  camera,
  controls,
  state,
  actions,
}) {
  const gui = new GUI({ title: 'Debug Settings', width: 304, container });
  gui.domElement.classList.add('butterfly-debug-gui');

  const syncable = {};

  // --- 1. Sequence & 3D Ring Rotation ---
  const fSeq = gui.addFolder('Sequence & Ring Rotation');
  fSeq
    .add({ replay: () => actions.replayFullSequence() }, 'replay')
    .name('▶ Replay Full Sequence');
  fSeq
    .add({ replayDrop: () => actions.replayRingDropOnly() }, 'replayDrop')
    .name('↓ Replay Ring Drop');
  fSeq.add({ toLogo: () => actions.jumpToStage('logo') }, 'toLogo').name('Jump → Logo');
  fSeq
    .add({ toDisperse: () => actions.jumpToStage('disperse') }, 'toDisperse')
    .name('Jump → Disperse');

  fSeq
    .add(config, 'autoSequence')
    .name('Auto Sequence')
    .onChange((v) => {
      state.autoSequence = v;
    });

  fSeq.add(config, 'logoHoldSec', 0.5, 6.0, 0.1).name('Logo Hold (s)');
  fSeq.add(config, 'logoDisperseSpeed', 0.2, 2.5, 0.05).name('Disperse Speed');
  fSeq
    .add(config, 'logoDisperseProgress', 0, 1, 0.005)
    .name('Disperse Progress')
    .listen()
    .onChange((v) => actions.setLogoManualStage('disperse', v));

  fSeq.add(config, 'ringDropAtDisperse', 0.1, 0.95, 0.02).name('Ring Drop Trigger');
  fSeq.add(config, 'ringDropDuration', 0.5, 4.0, 0.05).name('Ring Drop Time (s)');
  fSeq
    .add(config, 'ringDropProgress', 0, 1, 0.005)
    .name('Ring Drop Progress')
    .listen()
    .onChange((v) => actions.setLogoManualStage('ringDrop', v));

  fSeq.add(config, 'ringStartY', 4.0, 14.0, 0.2).name('Ring Start Y');
  fSeq.add(config, 'ringScale', 0.5, 2.0, 0.02).name('Ring Scale');

  // Full 3-axis Orientation + Axis-selectable Drop & Idle Spin controls
  fSeq.add(config, 'ringSpinAxis', ['Y', 'X', 'Z', 'Flower']).name('Spin Axis');
  fSeq.add(config, 'ringRotX', -3.14, 3.14, 0.01).name('Ring Rot X (Pitch)');
  fSeq.add(config, 'ringRotY', -3.14, 3.14, 0.01).name('Ring Rot Y (Yaw)');
  fSeq.add(config, 'ringRotZ', -3.14, 3.14, 0.01).name('Ring Rot Z (Roll)');
  fSeq.add(config, 'ringEntrySpins', -5.0, 5.0, 0.1).name('Drop Spins (Fast)');
  fSeq.add(config, 'ringIdleSpin', -1.5, 1.5, 0.01).name('Idle Spin (Slow)');
  fSeq.add(config, 'ringRestOwnAxis', -3.14, 3.14, 0.01).name('Flower Roll Angle');
  fSeq.add(config, 'ringFloatAmp', 0.0, 0.3, 0.005).name('Ring Float Amp');
  fSeq.add(config, 'keepDispersedDust').name('Keep Dust Behind Ring');

  // --- 2. Ring Shaders & Studio Lights (Gold + Diamonds PBR) ---
  const fRingShaders = gui.addFolder('Ring Shaders & Lights');
  const syncMat = () => actions.applyRingMaterials();
  const syncLights = () => actions.applyStudioLights();

  fRingShaders.addColor(config, 'goldTint').name('Gold Tint').onChange(syncMat);
  fRingShaders.add(config, 'goldMetalness', 0.0, 1.0, 0.01).name('Gold Metalness').onChange(syncMat);
  fRingShaders.add(config, 'goldRoughness', 0.0, 1.0, 0.01).name('Gold Roughness').onChange(syncMat);
  fRingShaders.add(config, 'goldEnvBoost', 0.0, 4.0, 0.05).name('Gold Env Boost').onChange(syncMat);
  fRingShaders.add(config, 'goldClearcoat', 0.0, 1.0, 0.02).name('Gold Clearcoat').onChange(syncMat);

  fRingShaders.add(config, 'diamondIOR', 1.2, 2.6, 0.01).name('Diamond IOR').onChange(syncMat);
  fRingShaders
    .add(config, 'diamondTransmission', 0.0, 1.0, 0.01)
    .name('Diamond Transmission')
    .onChange(syncMat);
  fRingShaders
    .add(config, 'diamondRoughness', 0.0, 0.5, 0.005)
    .name('Diamond Roughness')
    .onChange(syncMat);
  fRingShaders
    .add(config, 'diamondThickness', 0.0, 3.0, 0.05)
    .name('Diamond Thickness')
    .onChange(syncMat);
  fRingShaders
    .add(config, 'diamondDispersion', 0.0, 2.0, 0.02)
    .name('Diamond Dispersion')
    .onChange(syncMat);
  fRingShaders
    .add(config, 'diamondEnvBoost', 0.0, 5.0, 0.05)
    .name('Diamond Env Boost')
    .onChange(syncMat);
  fRingShaders
    .add(config, 'diamondSparkleGlow', 0.0, 1.5, 0.02)
    .name('Diamond Inner Glow')
    .onChange(syncMat);

  fRingShaders
    .add(config, 'studioExposure', 0.4, 3.0, 0.02)
    .name('Studio Exposure')
    .onChange((v) => {
      renderer.toneMappingExposure = v;
    });
  fRingShaders
    .add(config, 'keyLightIntensity', 0.0, 6.0, 0.1)
    .name('Key Light')
    .onChange(syncLights);
  fRingShaders
    .add(config, 'rimLightIntensity', 0.0, 6.0, 0.1)
    .name('Rim Light')
    .onChange(syncLights);
  fRingShaders
    .add(config, 'glintLightIntensity', 0.0, 15.0, 0.2)
    .name('Sparkle Glint Light')
    .onChange(syncLights);
  fRingShaders.add(config, 'glintSpeed', 0.0, 3.0, 0.05).name('Glint Orbit Speed');

  // --- 3. Logo Animation (logo.glb) ---
  const fLogo = gui.addFolder('Logo Animation (logo.glb)');

  fLogo
    .add(config, 'logoTimeline', 0, 1, 0.002)
    .name('Logo Timeline')
    .listen()
    .onChange((t) => actions.setLogoManualStage('timeline', t));

  fLogo.add(config, 'logoSpeed', 0.2, 2.5, 0.05).name('Playback Speed');
  fLogo.add(config, 'logoStageDelay', 0.2, 3.5, 0.05).name('Stage Delay (s)');
  fLogo.add(config, 'logoSticksSpeed', 0.25, 3.0, 0.05).name('Sticks Launch Speed');
  fLogo.add(config, 'logoRightSpeed', 0.25, 3.0, 0.05).name('Butterfly Launch Speed');
  fLogo.add(config, 'logoArcSpeed', 0.25, 3.0, 0.05).name('Arc Launch Speed');

  fLogo
    .add(config, 'logoSticksProgress', 0, 1, 0.005)
    .name('1a. Left Sticks')
    .listen()
    .onChange((v) => actions.setLogoManualStage('sticks', v));

  fLogo
    .add(config, 'logoArcProgress', 0, 1, 0.005)
    .name('1b. Top Arc')
    .listen()
    .onChange((v) => actions.setLogoManualStage('arc', v));

  fLogo
    .add(config, 'logoSticksScatter', 0.2, 4.0, 0.05)
    .name('V Stream Spread')
    .onChange((v) => {
      logoUniforms.uSticksScatter.value = v;
    });

  fLogo
    .add(config, 'logoSticksSize', 0.3, 2.0, 0.05)
    .name('V Particle Size')
    .onChange((v) => {
      logoUniforms.uSticksSizeMult.value = v;
    });

  fLogo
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

  fLogo
    .add(config, 'logoArcDensity', 0.2, 2.0, 0.05)
    .name('Arc Density')
    .onChange(() => actions.rebuildLogoParticles(config.logoParticleCount));

  fLogo
    .add(config, 'logoNoiseStrength', 0.0, 3.0, 0.05)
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

  fLogo
    .add(config, 'logoParticleCount', [25000, 40000, 54000, 75000, 100000])
    .name('Logo Particles')
    .onChange((val) => actions.rebuildLogoParticles(Number(val)));

  fLogo
    .add(config, 'logoAutoRotate')
    .name('Camera Auto Rotate')
    .onChange((v) => {
      controls.autoRotate = v;
    });
  fLogo.close();

  // --- 4. Particles ---
  const fParticles = gui.addFolder('Particles');
  fParticles
    .add(config, 'baseSize', 0.3, 3.0, 0.05)
    .name('Point Size')
    .onChange((v) => {
      logoUniforms.uBaseSize.value = v;
    });

  fParticles
    .add(config, 'alphaMult', 0.2, 2.5, 0.05)
    .name('Brightness')
    .onChange((v) => {
      logoUniforms.uAlphaMult.value = v;
    });

  fParticles
    .add(config, 'glowBoost', 0.0, 2.0, 0.05)
    .name('Flight Glow')
    .onChange((v) => {
      logoUniforms.uGlowBoost.value = v;
    });

  fParticles
    .add(config, 'additiveBlending')
    .name('Additive Blend')
    .onChange((useAdditive) => {
      logoMaterial.blending = useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
      logoMaterial.needsUpdate = true;
    });

  fParticles
    .add(config, 'pixelRatio', 0.5, 2.0, 0.25)
    .name('Pixel Ratio')
    .onChange((pr) => {
      renderer.setPixelRatio(pr);
      renderer.setSize(window.innerWidth, window.innerHeight);
      logoUniforms.uPixelRatio.value = pr;
    });
  fParticles.close();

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
      logoUniforms.uColorPrimary.value.set(hex);
    });

  syncable.colorSecondary = fColors
    .addColor(config, 'colorSecondary')
    .name('Secondary')
    .onChange((hex) => {
      state.targetPalette.secondary.set(hex);
      logoUniforms.uColorSecondary.value.set(hex);
    });

  syncable.colorAccent = fColors
    .addColor(config, 'colorAccent')
    .name('Accent / Sparkles')
    .onChange((hex) => {
      state.targetPalette.accent.set(hex);
      logoUniforms.uColorAccent.value.set(hex);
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
      logoUniforms.uMouseRadius.value = v;
    });

  fCam
    .add(config, 'cursorStrength', 0.0, 2.5, 0.05)
    .name('Cursor Strength')
    .onChange((v) => {
      logoUniforms.uMouseStrength.value = v;
    });

  fCam
    .add(config, 'autoRotateSpeed', -3.0, 3.0, 0.05)
    .name('Orbit Speed')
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
      const prevLogoCount = config.logoParticleCount;
      const prevArcDensity = config.logoArcDensity;
      Object.assign(config, defaults);

      if (
        config.logoParticleCount !== prevLogoCount ||
        config.logoArcDensity !== prevArcDensity
      ) {
        actions.rebuildLogoParticles(config.logoParticleCount);
      }

      logoUniforms.uBaseSize.value = config.baseSize;
      logoUniforms.uAlphaMult.value = config.alphaMult;
      logoUniforms.uGlowBoost.value = config.glowBoost;
      logoUniforms.uSticksScatter.value = config.logoSticksScatter;
      logoUniforms.uSticksSizeMult.value = config.logoSticksSize;
      logoUniforms.uButterflyFlyOffset.value.set(
        config.logoFlyFromX,
        config.logoFlyFromY,
        config.logoFlyFromZ
      );
      logoUniforms.uArcFeather.value = config.logoArcFeather;
      logoUniforms.uArcFlyFromX.value = config.logoArcFlyFromX;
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

      logoMaterial.blending = config.additiveBlending
        ? THREE.AdditiveBlending
        : THREE.NormalBlending;
      logoMaterial.needsUpdate = true;

      renderer.setPixelRatio(config.pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.toneMappingExposure = config.studioExposure;
      logoUniforms.uPixelRatio.value = config.pixelRatio;

      actions.applyRingMaterials();
      actions.applyStudioLights();

      controls.autoRotate = config.logoAutoRotate;
      controls.autoRotateSpeed = config.autoRotateSpeed;
      camera.fov = config.cameraFov;
      camera.updateProjectionMatrix();

      document.documentElement.style.setProperty('--bg-radial', config.bgCenter);
      document.documentElement.style.setProperty('--bg-deep', config.bgEdge);
      const hud = document.querySelector('.hud-bottom');
      if (hud) hud.style.display = config.showBottomHud ? '' : 'none';

      actions.applyPalette(config.palette);
      actions.resetCamera();
      actions.replayFullSequence();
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
      syncable.palette?.updateDisplay();
      syncable.colorPrimary?.updateDisplay();
      syncable.colorSecondary?.updateDisplay();
      syncable.colorAccent?.updateDisplay();
    },
  };
}
