import GUI from 'lil-gui';

/**
 * Minimal Debug Settings panel keeping ONLY 3D Ring rotation & spin controls.
 */
export function createDebugPanel({ container, config, defaults, actions }) {
  const gui = new GUI({ title: 'Ring Rotation', width: 280, container });
  gui.domElement.classList.add('butterfly-debug-gui');

  gui
    .add({ replayDrop: () => actions.replayRingDropOnly() }, 'replayDrop')
    .name('↓ Replay Ring Drop');
  gui
    .add({ replayAll: () => actions.replayFullSequence() }, 'replayAll')
    .name('▶ Replay Full Sequence');

  gui.add(config, 'ringSpinAxis', ['Z', 'X', 'Y', 'Flower']).name('Spin Axis');
  gui.add(config, 'ringEntrySpins', -5.0, 5.0, 0.1).name('Drop Spins (Fast)');
  gui.add(config, 'ringIdleSpin', -1.5, 1.5, 0.01).name('Idle Spin (Slow)');
  gui.add(config, 'ringDropDuration', 0.5, 4.0, 0.05).name('Drop Time (s)');

  gui.add(config, 'ringRotX', -3.14, 3.14, 0.01).name('Rot X (Pitch)');
  gui.add(config, 'ringRotY', -3.14, 3.14, 0.01).name('Rot Y (Yaw)');
  gui.add(config, 'ringRotZ', -3.14, 3.14, 0.01).name('Rot Z (Roll)');
  gui.add(config, 'ringRestOwnAxis', -3.14, 3.14, 0.01).name('Flower Roll');
  gui.add(config, 'ringFloatAmp', 0.0, 0.3, 0.005).name('Float Amp');

  gui
    .add(
      {
        resetRotation: () => {
          config.ringSpinAxis = defaults.ringSpinAxis;
          config.ringEntrySpins = defaults.ringEntrySpins;
          config.ringIdleSpin = defaults.ringIdleSpin;
          config.ringDropDuration = defaults.ringDropDuration;
          config.ringRotX = defaults.ringRotX;
          config.ringRotY = defaults.ringRotY;
          config.ringRotZ = defaults.ringRotZ;
          config.ringRestOwnAxis = defaults.ringRestOwnAxis;
          config.ringFloatAmp = defaults.ringFloatAmp;
          refreshAll();
          actions.replayRingDropOnly();
        },
      },
      'resetRotation'
    )
    .name('↺ Reset Rotation');

  function refreshAll() {
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
  }

  return {
    gui,
    refreshAll,
    syncColors() {},
  };
}
