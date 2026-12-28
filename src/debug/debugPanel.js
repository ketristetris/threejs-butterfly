import GUI from 'lil-gui';

/**
 * Compact mobile-ready Debug Panel for tuning Diamonds, Gold & Lights, and Ring Rotation live.
 */
export function createDebugPanel({ container, config, defaults, renderer, logoUniforms, actions }) {
  const gui = new GUI({ title: 'Diamond & Ring Debug', width: 268, container });
  gui.domElement.classList.add('butterfly-debug-gui');

  const syncMat = () => actions.applyRingMaterials();
  const syncLights = () => actions.applyStudioLights();

  gui
    .add({ replayDrop: () => actions.replayRingDropOnly() }, 'replayDrop')
    .name('↓ Show Ring Drop');

  // --- 1. Diamonds (open by default for quick mobile tuning!) ---
  const fDiamonds = gui.addFolder('Diamonds');
  fDiamonds
    .add(config, 'diamondTransmission', 0.0, 1.0, 0.05)
    .name('Transmission')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'transmissionResScale', 0.15, 1.0, 0.05)
    .name('Transm. Res Scale')
    .onChange((v) => {
      renderer.transmissionResolutionScale = v;
    });
  fDiamonds
    .add(config, 'diamondDispersion', 0.0, 1.5, 0.05)
    .name('Dispersion')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondMetalness', 0.0, 1.0, 0.02)
    .name('Metalness')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondRoughness', 0.0, 0.4, 0.01)
    .name('Roughness')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondIOR', 1.2, 2.6, 0.02)
    .name('IOR')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondThickness', 0.0, 3.0, 0.05)
    .name('Thickness')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondEnvBoost', 0.0, 6.0, 0.1)
    .name('Env Reflections')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondColorBoost', 0.5, 2.5, 0.05)
    .name('Color Brightness')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondSparkleGlow', 0.0, 1.5, 0.02)
    .name('Inner Glow')
    .onChange(syncMat);
  fDiamonds
    .add(config, 'diamondClearcoat', 0.0, 1.0, 0.05)
    .name('Clearcoat')
    .onChange(syncMat);

  // --- 2. Gold & Lights ---
  const fLights = gui.addFolder('Gold & Lights');
  fLights.addColor(config, 'goldTint').name('Gold Tint').onChange(syncMat);
  fLights.add(config, 'goldRoughness', 0.0, 1.0, 0.02).name('Gold Roughness').onChange(syncMat);
  fLights.add(config, 'goldEnvBoost', 0.0, 3.0, 0.05).name('Gold Env Boost').onChange(syncMat);
  fLights
    .add(config, 'studioExposure', 0.5, 2.5, 0.02)
    .name('Exposure')
    .onChange((v) => {
      renderer.toneMappingExposure = v;
    });
  fLights.add(config, 'keyLightIntensity', 0.0, 6.0, 0.1).name('Key Light').onChange(syncLights);
  fLights.add(config, 'rimLightIntensity', 0.0, 6.0, 0.1).name('Rim Light').onChange(syncLights);
  fLights
    .add(config, 'glintLightIntensity', 0.0, 18.0, 0.2)
    .name('Sparkle Glint')
    .onChange(syncLights);
  fLights.add(config, 'glintSpeed', 0.0, 3.5, 0.05).name('Glint Speed');
  fLights
    .add(config, 'dustKeepRatio', 0.05, 1.0, 0.05)
    .name('Bg Dust Amount')
    .onChange((v) => {
      logoUniforms.uDustKeepRatio.value = v;
    });
  fLights.add(config, 'dustDimLevel', 0.0, 1.0, 0.02).name('Bg Dust Brightness');
  fLights.close();

  // --- 3. Ring Rotation ---
  const fRot = gui.addFolder('Ring Rotation');
  fRot.add(config, 'ringSpinAxis', ['Z', 'X', 'Y', 'Flower']).name('Spin Axis');
  fRot.add(config, 'ringEntrySpins', -5.0, 5.0, 0.1).name('Drop Spins');
  fRot.add(config, 'ringIdleSpin', -1.5, 1.5, 0.01).name('Idle Spin');
  fRot.add(config, 'ringDropDuration', 0.5, 4.5, 0.05).name('Drop Time (s)');
  fRot.add(config, 'ringRotX', -3.14, 3.14, 0.01).name('Rot X');
  fRot.add(config, 'ringRotY', -3.14, 3.14, 0.01).name('Rot Y');
  fRot.add(config, 'ringRotZ', -3.14, 3.14, 0.01).name('Rot Z');
  fRot.add(config, 'ringRestOwnAxis', -3.14, 3.14, 0.01).name('Flower Roll');
  fRot.add(config, 'ringFloatAmp', 0.0, 0.3, 0.005).name('Float Amp');
  fRot.close();

  gui
    .add(
      {
        resetAll: () => {
          Object.assign(config, defaults);
          renderer.toneMappingExposure = config.studioExposure;
          renderer.transmissionResolutionScale = config.transmissionResScale;
          logoUniforms.uDustKeepRatio.value = config.dustKeepRatio;
          syncMat();
          syncLights();
          refreshAll();
        },
      },
      'resetAll'
    )
    .name('↺ Reset Defaults');

  function refreshAll() {
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }

  return {
    gui,
    refreshAll,
    syncColors() {},
  };
}
