# Three.js Butterfly — GPU Particle Morph

An optimized Three.js WebGL particle assembly animation where tens of thousands of GPU-driven glowing particles swirl out of a cosmic nebula and converge into a living, flapping 3D butterfly.

## Highlights

- **100% GPU-animated (`ShaderMaterial`)** — all morphing, staggered vortex trajectories, wing flapping, ambient stardust motion, and cursor turbulence run in custom GLSL shaders with zero per-frame CPU buffer updates.
- **Single draw call** — renders 28k–54k particles (adaptively scaled to hardware) in a single `THREE.Points` draw call with additive blending, disabled depth writes, early circular fragment discard, and capped DPR.
- **Procedural 3D anatomical butterfly** — area-weighted Bezier wing membranes, scalloped outer contours, luminous venation lines, iridescent eyespots, tapered body, and curved antennae.
- **Interactive controls** — drag to orbit, move cursor through the wings for 3D particle repulsion, switch states (*Butterfly*, *Disperse*, *Chrysalis*), scrub the morph progress, or switch color palettes (*Morpho*, *Monarch*, *Aurora*, *Gold*).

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
