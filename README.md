# Three.js Butterfly & Logo — GPU Particle Morph

An optimized Three.js WebGL particle showcase featuring a 3-stage `logo.glb` reveal animation (left strokes forming from small particles → 3D butterfly launching from the right wing → top arc revealing left-to-right) alongside the interactive **Butterfly → Ring** particle morph.

## Highlights

- **3D Logo Sequence (`public/models/logo.glb`)**:
  1. Two leftmost diagonal strokes gradually assemble from tiny drifting particles.
  2. The right butterfly-wing part of `logo.glb` materializes while a living, flapping 3D particle butterfly swoops out from the right side.
  3. The top arc sweeps smoothly from left to right with a champagne-gold highlight.
- **100% GPU-animated (`ShaderMaterial`)** — runs in 1–2 draw calls with zero per-frame CPU buffer updates.
- **Full Debug Settings window (`lil-gui`)** — press **Debug** or `D` / `H` to tune every stage of the **Logo Animation**, butterfly flight trajectory, arc sweep feather, particle count, colors, background, and camera.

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
