# Three.js Butterfly → Ring — GPU Particle Morph

An optimized Three.js WebGL particle animation where tens of thousands of GPU-driven glowing particles swirl out of a cosmic nebula into a living 3D butterfly, and then seamlessly morph into a sculpted, rotating 3D ring.

## Highlights

- **100% GPU-animated (`ShaderMaterial`)** — nebula assembly, organic butterfly wing flapping, swirling butterfly-to-ring transformation, and 3D cursor repulsion all run in custom GLSL shaders with zero per-frame CPU buffer updates.
- **Single draw call** — renders 25k–54k particles (adaptively scaled to hardware, configurable up to 100k in the debug window) in a single `THREE.Points` draw call.
- **Automatic sequence (`Nebula → Butterfly → Ring`)** — forms the 3D butterfly, showcases its wingbeat, then streams particles into a sculpted beveled 3D ring with sparkling micro-pavé accents.
- **Full Debug Settings window (`lil-gui`)** — toggle with the **Debug** button or `D` / `H` key to tune particle count, size, brightness, morph speeds, wing physics, ring tilt/spin/scale, custom colors, background gradient, cursor repulsion, and camera FOV live.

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

## GitHub Pages Deployment

A GitHub Actions workflow (`.github/workflows/deploy.yml`) is included. Enable **Settings → Pages → Source: GitHub Actions** once in the repository settings, and every push to `main` deploys automatically.
