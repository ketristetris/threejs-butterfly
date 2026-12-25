# Three.js Butterfly → Ring — GPU Particle Morph

An optimized Three.js WebGL particle animation where tens of thousands of GPU-driven glowing particles swirl out of a cosmic nebula into a living 3D butterfly, and then seamlessly morph into a sculpted, rotating 3D ring.

## Highlights

- **100% GPU-animated (`ShaderMaterial`)** — nebula assembly, organic butterfly wing flapping, swirling butterfly-to-ring transformation, and 3D cursor repulsion all run in custom GLSL shaders with zero per-frame CPU buffer updates.
- **Single draw call** — renders 28k–54k particles (adaptively scaled to hardware) in a single `THREE.Points` draw call with additive blending, disabled depth writes, early circular fragment discard, and capped DPR.
- **Automatic sequence (`Nebula → Butterfly → Ring`)** — forms the 3D butterfly, showcases its wingbeat for ~3.2 seconds, then streams particles into a sculpted beveled 3D ring with sparkling micro-pavé accents.
- **Interactive controls** — switch directly between **Butterfly**, **Ring**, and **Disperse**, press **Replay** (`Space`) for the full sequence, scrub **Form** across all stages, or switch color palettes (*Morpho*, *Monarch*, *Aurora*, *Gold*).

## Getting Started

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```
