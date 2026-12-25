import * as THREE from 'three';

/**
 * Deterministic fast PRNG (Mulberry32) so particle distribution is reproducible
 * and evenly balanced across sessions.
 */
function createRng(seed = 20260419) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function evalCubicBezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

function evalCubicBezier3D(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    z: uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z,
  };
}

/**
 * Builds an area-weighted star-shaped contour table for uniform interior sampling
 * and crisp scalloped perimeter sampling.
 */
function buildWingContour(origin, segments, scallopFn, samplesPerSegment = 96) {
  const points = [];
  const segCount = segments.length;

  for (let s = 0; s < segCount; s++) {
    const [p0, p1, p2, p3] = segments[s];
    for (let i = 0; i < samplesPerSegment; i++) {
      const t = i / samplesPerSegment;
      const pt = evalCubicBezier(p0, p1, p2, p3, t);

      if (scallopFn) {
        const offset = scallopFn(s, t);
        if (offset !== 0) {
          const dx = pt.x - origin.x;
          const dy = pt.y - origin.y;
          const len = Math.hypot(dx, dy) || 1;
          pt.x += (dx / len) * offset;
          pt.y += (dy / len) * offset;
        }
      }

      points.push({ x: pt.x, y: pt.y, seg: s, segT: t });
    }
  }

  // Area-weighted CDF of triangles (origin, points[i], points[i+1])
  const n = points.length;
  const cdf = new Float64Array(n);
  let totalArea = 0;

  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const area =
      0.5 *
      Math.abs(
        (a.x - origin.x) * (b.y - origin.y) - (b.x - origin.x) * (a.y - origin.y)
      );
    totalArea += area;
    cdf[i] = totalArea;
  }

  for (let i = 0; i < n; i++) {
    cdf[i] /= totalArea || 1;
  }

  return { origin, points, cdf };
}

function sampleContourIndex(cdf, u) {
  let lo = 0;
  let hi = cdf.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cdf[mid] < u) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function createForewingContour() {
  const origin = { x: 0.14, y: 0.24 };
  const segments = [
    [
      { x: 0.08, y: 0.36 },
      { x: 0.86, y: 1.24 },
      { x: 1.92, y: 1.88 },
      { x: 2.66, y: 1.56 },
    ],
    [
      { x: 2.66, y: 1.56 },
      { x: 2.82, y: 1.04 },
      { x: 2.40, y: 0.34 },
      { x: 1.86, y: -0.18 },
    ],
    [
      { x: 1.86, y: -0.18 },
      { x: 1.24, y: -0.26 },
      { x: 0.56, y: -0.08 },
      { x: 0.08, y: 0.04 },
    ],
    [
      { x: 0.08, y: 0.04 },
      { x: 0.08, y: 0.15 },
      { x: 0.08, y: 0.26 },
      { x: 0.08, y: 0.36 },
    ],
  ];

  const scallopFn = (seg, t) => {
    if (seg === 1) {
      return Math.sin(t * Math.PI) * (0.045 * Math.sin(t * Math.PI * 11));
    }
    return 0;
  };

  return buildWingContour(origin, segments, scallopFn, 100);
}

function createHindwingContour() {
  const origin = { x: 0.11, y: -0.20 };
  const segments = [
    [
      { x: 0.08, y: 0.02 },
      { x: 0.82, y: 0.06 },
      { x: 1.46, y: -0.06 },
      { x: 1.78, y: -0.36 },
    ],
    [
      { x: 1.78, y: -0.36 },
      { x: 1.90, y: -0.88 },
      { x: 1.56, y: -1.42 },
      { x: 0.96, y: -1.72 },
    ],
    [
      { x: 0.96, y: -1.72 },
      { x: 0.52, y: -1.62 },
      { x: 0.24, y: -1.04 },
      { x: 0.08, y: -0.44 },
    ],
    [
      { x: 0.08, y: -0.44 },
      { x: 0.08, y: -0.28 },
      { x: 0.08, y: -0.14 },
      { x: 0.08, y: 0.02 },
    ],
  ];

  const scallopFn = (seg, t) => {
    if (seg === 1) {
      const wave = Math.sin(t * Math.PI) * (0.055 * Math.sin(t * Math.PI * 9));
      const tailDist = (t - 0.68) / 0.085;
      const tail = 0.26 * Math.exp(-tailDist * tailDist);
      return wave + tail;
    }
    return 0;
  };

  return buildWingContour(origin, segments, scallopFn, 100);
}

const FOREWING_VEINS = [
  [
    { x: 0.12, y: 0.31 },
    { x: 0.62, y: 0.64 },
    { x: 1.08, y: 0.92 },
    { x: 1.48, y: 0.95 },
  ],
  [
    { x: 0.12, y: 0.20 },
    { x: 0.58, y: 0.34 },
    { x: 1.05, y: 0.44 },
    { x: 1.44, y: 0.58 },
  ],
  [
    { x: 0.85, y: 0.78 },
    { x: 1.45, y: 1.18 },
    { x: 2.02, y: 1.44 },
    { x: 2.54, y: 1.50 },
  ],
  [
    { x: 1.26, y: 0.88 },
    { x: 1.78, y: 1.08 },
    { x: 2.24, y: 1.18 },
    { x: 2.60, y: 1.22 },
  ],
  [
    { x: 1.38, y: 0.74 },
    { x: 1.84, y: 0.82 },
    { x: 2.22, y: 0.84 },
    { x: 2.52, y: 0.80 },
  ],
  [
    { x: 1.38, y: 0.56 },
    { x: 1.78, y: 0.56 },
    { x: 2.08, y: 0.48 },
    { x: 2.34, y: 0.40 },
  ],
  [
    { x: 1.16, y: 0.40 },
    { x: 1.54, y: 0.30 },
    { x: 1.84, y: 0.16 },
    { x: 2.08, y: 0.04 },
  ],
  [
    { x: 0.62, y: 0.20 },
    { x: 1.04, y: 0.08 },
    { x: 1.44, y: -0.06 },
    { x: 1.80, y: -0.15 },
  ],
];

const HINDWING_VEINS = [
  [
    { x: 0.12, y: -0.06 },
    { x: 0.62, y: -0.08 },
    { x: 1.18, y: -0.18 },
    { x: 1.66, y: -0.36 },
  ],
  [
    { x: 0.14, y: -0.14 },
    { x: 0.68, y: -0.28 },
    { x: 1.24, y: -0.48 },
    { x: 1.72, y: -0.72 },
  ],
  [
    { x: 0.14, y: -0.22 },
    { x: 0.62, y: -0.48 },
    { x: 1.14, y: -0.82 },
    { x: 1.56, y: -1.16 },
  ],
  [
    { x: 0.12, y: -0.28 },
    { x: 0.52, y: -0.68 },
    { x: 0.94, y: -1.16 },
    { x: 1.24, y: -1.62 },
  ],
  [
    { x: 0.12, y: -0.34 },
    { x: 0.36, y: -0.78 },
    { x: 0.62, y: -1.24 },
    { x: 0.86, y: -1.60 },
  ],
  [
    { x: 0.10, y: -0.38 },
    { x: 0.24, y: -0.80 },
    { x: 0.38, y: -1.16 },
    { x: 0.52, y: -1.44 },
  ],
];

/**
 * Samples a sculpted 3D luxury band ring (comfort-fit chamfered band +
 * luminous beveled rim ridges + delicate central pavé sparkle line).
 * Built in local XZ plane (symmetry axis = Y) so the shader can spin it
 * cleanly around its own axis and present it at a graceful 3D angle.
 */
function sampleSculptedRingPoint(rng, isDust) {
  if (isDust) {
    // Soft ambient halo orbiting around the ring
    const ang = rng() * Math.PI * 2;
    const rad = 2.45 + Math.pow(rng(), 0.7) * 3.6;
    const y = (rng() - 0.5) * 2.8;
    return {
      x: Math.cos(ang) * rad,
      y,
      z: Math.sin(ang) * rad,
      accent: rng() > 0.65 ? 0.9 : 0.25,
    };
  }

  const R = 1.92; // Major ring radius
  const halfH = 0.32; // Half band height (total height = 0.64)
  const halfT = 0.135; // Half radial thickness (total thickness = 0.27)
  const theta = rng() * Math.PI * 2;
  const feature = rng();

  let r = R;
  let y = 0;
  let accent = 0.2;

  if (feature < 0.32) {
    // 1. Crisp luminous beveled rim ridges (top/bottom outer & inner edges)
    const topSign = rng() < 0.5 ? 1 : -1;
    const outSign = rng() < 0.68 ? 1 : -1;
    const jitter = (rng() - 0.5) * 0.022;
    r = R + outSign * (halfT - 0.015) + jitter;
    y = topSign * (halfH - 0.015) + (rng() - 0.5) * 0.022;
    accent = outSign > 0 ? 0.96 : 0.72;
  } else if (feature < 0.74) {
    // 2. Sculpted outer & inner comfort-fit band surfaces
    const u = rng() * 2 - 1; // -1..1 across band height
    const isOuter = rng() < 0.62;
    // Slight convex dome profile on outer & inner walls
    const profileBulge = Math.cos(u * Math.PI * 0.5) * 0.045;
    if (isOuter) {
      r = R + halfT + profileBulge + (rng() - 0.5) * 0.016;
      accent = 0.22 + (1 - Math.abs(u)) * 0.22;
    } else {
      r = R - halfT - profileBulge * 0.55 + (rng() - 0.5) * 0.016;
      accent = 0.12;
    }
    y = u * halfH;
  } else if (feature < 0.88) {
    // 3. Top and bottom flat beveled side walls
    const topSign = rng() < 0.5 ? 1 : -1;
    const v = rng() * 2 - 1; // inner -> outer across thickness
    r = R + v * halfT;
    y = topSign * (halfH + (1 - v * v) * 0.018) + (rng() - 0.5) * 0.012;
    accent = 0.45 + Math.abs(v) * 0.35;
  } else {
    // 4. Central luminous channel + discrete micro-pavé sparkle clusters around the band
    const pavéCount = 36;
    if (rng() < 0.58) {
      // Sparkling pavé points spaced evenly around the outer circumference
      const idx = Math.floor(rng() * pavéCount);
      const baseTheta = (idx / pavéCount) * Math.PI * 2;
      const spread = (rng() - 0.5) * 0.032;
      const tPave = baseTheta + spread;
      const pRad = R + halfT + 0.055 + (rng() - 0.5) * 0.02;
      const pY = (rng() - 0.5) * 0.07;
      return {
        x: Math.cos(tPave) * pRad,
        y: pY,
        z: Math.sin(tPave) * pRad,
        accent: 1.0,
      };
    } else {
      // Twin delicate engraved accent grooves flanking the center line
      const grooveSign = rng() < 0.5 ? 1 : -1;
      r = R + halfT + 0.042;
      y = grooveSign * 0.115 + (rng() - 0.5) * 0.012;
      accent = 0.88;
    }
  }

  return {
    x: Math.cos(theta) * r,
    y,
    z: Math.sin(theta) * r,
    accent,
  };
}

/**
 * Generates an optimized BufferGeometry containing all GPU attributes:
 *  - position  (vec3): 3D Butterfly target coordinates
 *  - aScatter  (vec3): Initial swirling cosmic nebula cloud coordinates
 *  - aRing     (vec3): Sculpted 3D Ring target coordinates
 *  - aColorMix (vec4): [gradientFactor, butterflyAccent, role(0=body,0.5=dust,1=wing), ringAccent]
 *  - aMeta     (vec4): [wingSide(-1/0/+1), wingDistNorm, staggerDelay, particleSize]
 */
export function createButterflyParticleGeometry(particleCount = 50000) {
  const rng = createRng(42077);
  const forewing = createForewingContour();
  const hindwing = createHindwingContour();

  const positions = new Float32Array(particleCount * 3);
  const scatter = new Float32Array(particleCount * 3);
  const ring = new Float32Array(particleCount * 3);
  const colorMix = new Float32Array(particleCount * 4);
  const meta = new Float32Array(particleCount * 4);

  const nForeMembrane = Math.floor(particleCount * 0.32);
  const nHindMembrane = Math.floor(particleCount * 0.20);
  const nWingEdges = Math.floor(particleCount * 0.16);
  const nVeins = Math.floor(particleCount * 0.12);
  const nSpots = Math.floor(particleCount * 0.06);
  const nBody = Math.floor(particleCount * 0.06);
  const nAntennae = Math.floor(particleCount * 0.02);

  const writeAuxTargets = (i, bx, by, bz, isDust = false) => {
    const i3 = i * 3;

    // 1. Swirling spiral cosmic nebula cloud
    const arm = i % 3;
    const armAngle = (arm / 3) * Math.PI * 2;
    const rad = 2.4 + Math.pow(rng(), 0.72) * 8.6;
    const swirl = rad * 0.52 + armAngle + (rng() - 0.5) * 1.15;
    const spreadY = (rng() - 0.5) * (2.6 + rad * 0.32);
    const radialJitter = (rng() - 0.5) * 1.4;

    scatter[i3] = Math.cos(swirl) * (rad + radialJitter);
    scatter[i3 + 1] = spreadY + Math.sin(swirl * 1.5) * 0.85;
    scatter[i3 + 2] = Math.sin(swirl) * (rad + radialJitter) * 0.82 - 0.6;

    // 2. Sculpted 3D Ring target
    const rPt = sampleSculptedRingPoint(rng, isDust);
    ring[i3] = rPt.x;
    ring[i3 + 1] = rPt.y;
    ring[i3 + 2] = rPt.z;

    // 3. Butterfly target
    positions[i3] = bx;
    positions[i3 + 1] = by;
    positions[i3 + 2] = bz;

    return rPt.accent;
  };

  const wingZ = (xAbs, y, rFrac, isHind) => {
    const camber = Math.sin(rFrac * Math.PI) * 0.16;
    const twist = (y - 0.15) * 0.045 * xAbs;
    const thickness = (rng() - 0.5) * 0.035;
    return camber + twist + thickness - (isHind ? 0.085 : 0.0);
  };

  let idx = 0;

  // --- 1. Forewing interior membrane ---
  for (let k = 0; k < nForeMembrane; k++, idx++) {
    const side = k & 1 ? 1 : -1;
    const ci = sampleContourIndex(forewing.cdf, rng());
    const pA = forewing.points[ci];
    const pB = forewing.points[(ci + 1) % forewing.points.length];
    const f = rng();
    const edgeX = pA.x + (pB.x - pA.x) * f;
    const edgeY = pA.y + (pB.y - pA.y) * f;

    const r = Math.sqrt(rng());
    const xAbs = forewing.origin.x + (edgeX - forewing.origin.x) * r;
    const y = forewing.origin.y + (edgeY - forewing.origin.y) * r;
    const z = wingZ(xAbs, y, r, false);

    const ringAccent = writeAuxTargets(idx, xAbs * side, y, z, false);

    const distNorm = Math.min(1, xAbs / 2.75);
    const isOuterRim = r > 0.86 ? (r - 0.86) / 0.14 : 0;

    const i4 = idx * 4;
    colorMix[i4] = Math.min(1, distNorm * 0.85 + Math.max(0, y) * 0.12);
    colorMix[i4 + 1] = isOuterRim * 0.55;
    colorMix[i4 + 2] = 1.0;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = side;
    meta[i4 + 1] = distNorm;
    meta[i4 + 2] = Math.min(1, distNorm * 0.65 + rng() * 0.35);
    meta[i4 + 3] = 0.75 + rng() * 0.95;
  }

  // --- 2. Hindwing interior membrane ---
  for (let k = 0; k < nHindMembrane; k++, idx++) {
    const side = k & 1 ? 1 : -1;
    const ci = sampleContourIndex(hindwing.cdf, rng());
    const pA = hindwing.points[ci];
    const pB = hindwing.points[(ci + 1) % hindwing.points.length];
    const f = rng();
    const edgeX = pA.x + (pB.x - pA.x) * f;
    const edgeY = pA.y + (pB.y - pA.y) * f;

    const r = Math.sqrt(rng());
    const xAbs = hindwing.origin.x + (edgeX - hindwing.origin.x) * r;
    const y = hindwing.origin.y + (edgeY - hindwing.origin.y) * r;
    const z = wingZ(xAbs, y, r, true);

    const ringAccent = writeAuxTargets(idx, xAbs * side, y, z, false);

    const distNorm = Math.min(1, Math.hypot(xAbs, y * 0.6) / 2.65);
    const isOuterRim = r > 0.84 ? (r - 0.84) / 0.16 : 0;

    const i4 = idx * 4;
    colorMix[i4] = Math.min(1, 0.25 + distNorm * 0.75);
    colorMix[i4 + 1] = isOuterRim * 0.6;
    colorMix[i4 + 2] = 1.0;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = side;
    meta[i4 + 1] = Math.min(1, xAbs / 2.65);
    meta[i4 + 2] = Math.min(1, 0.1 + distNorm * 0.6 + rng() * 0.3);
    meta[i4 + 3] = 0.72 + rng() * 0.9;
  }

  // --- 3. Crisp Luminous Wing Margins ---
  for (let k = 0; k < nWingEdges; k++, idx++) {
    const side = k & 1 ? 1 : -1;
    const isHind = rng() < 0.42;
    const contour = isHind ? hindwing : forewing;
    const usableCount = Math.floor(contour.points.length * 0.75);
    const pIdx = Math.floor(rng() * usableCount);
    const pA = contour.points[pIdx];
    const pB = contour.points[(pIdx + 1) % contour.points.length];
    const f = rng();

    const edgeX = pA.x + (pB.x - pA.x) * f;
    const edgeY = pA.y + (pB.y - pA.y) * f;
    const r = 0.955 + rng() * 0.05;
    const xAbs = contour.origin.x + (edgeX - contour.origin.x) * r;
    const y = contour.origin.y + (edgeY - contour.origin.y) * r;
    const z = wingZ(xAbs, y, r, isHind) + (rng() - 0.5) * 0.02;

    const ringAccent = writeAuxTargets(idx, xAbs * side, y, z, false);

    const distNorm = Math.min(1, xAbs / 2.75);
    const i4 = idx * 4;
    colorMix[i4] = 0.92;
    colorMix[i4 + 1] = 0.85 + rng() * 0.15;
    colorMix[i4 + 2] = 1.0;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = side;
    meta[i4 + 1] = distNorm;
    meta[i4 + 2] = Math.min(1, 0.25 + distNorm * 0.55 + rng() * 0.2);
    meta[i4 + 3] = 0.95 + rng() * 0.85;
  }

  // --- 4. Delicate Anatomical Wing Veins ---
  for (let k = 0; k < nVeins; k++, idx++) {
    const side = k & 1 ? 1 : -1;
    const isHind = rng() < 0.40;
    const veinList = isHind ? HINDWING_VEINS : FOREWING_VEINS;
    const vein = veinList[Math.floor(rng() * veinList.length)];
    const t = rng();
    const pt = evalCubicBezier(vein[0], vein[1], vein[2], vein[3], t);

    const jitter = 0.018;
    const xAbs = Math.max(0.08, pt.x + (rng() - 0.5) * jitter);
    const y = pt.y + (rng() - 0.5) * jitter;
    const z = wingZ(xAbs, y, 0.3 + t * 0.65, isHind) + 0.015;

    const ringAccent = writeAuxTargets(idx, xAbs * side, y, z, false);

    const distNorm = Math.min(1, xAbs / 2.75);
    const i4 = idx * 4;
    colorMix[i4] = 0.35 + t * 0.6;
    colorMix[i4 + 1] = 0.72 + rng() * 0.28;
    colorMix[i4 + 2] = 1.0;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = side;
    meta[i4 + 1] = distNorm;
    meta[i4 + 2] = Math.min(1, t * 0.55 + rng() * 0.25);
    meta[i4 + 3] = 0.7 + rng() * 0.65;
  }

  // --- 5. Decorative Eyespots & Apex Speckles ---
  const spots = [
    { x: 2.18, y: 1.32, rad: 0.11, isHind: false, ring: false },
    { x: 2.34, y: 1.05, rad: 0.09, isHind: false, ring: false },
    { x: 2.26, y: 0.74, rad: 0.085, isHind: false, ring: false },
    { x: 2.08, y: 0.42, rad: 0.08, isHind: false, ring: false },
    { x: 1.32, y: 0.72, rad: 0.22, isHind: false, ring: true },
    { x: 1.12, y: -0.96, rad: 0.19, isHind: true, ring: true },
    { x: 1.38, y: -0.58, rad: 0.11, isHind: true, ring: false },
    { x: 0.86, y: -1.32, rad: 0.09, isHind: true, ring: false },
  ];

  for (let k = 0; k < nSpots; k++, idx++) {
    const side = k & 1 ? 1 : -1;
    const sp = spots[Math.floor(rng() * spots.length)];
    const ang = rng() * Math.PI * 2;
    const rr = sp.ring
      ? sp.rad * (0.65 + rng() * 0.38)
      : sp.rad * Math.sqrt(rng());

    const xAbs = sp.x + Math.cos(ang) * rr;
    const y = sp.y + Math.sin(ang) * rr;
    const z = wingZ(xAbs, y, 0.72, sp.isHind) + 0.025;

    const ringAccent = writeAuxTargets(idx, xAbs * side, y, z, false);

    const distNorm = Math.min(1, xAbs / 2.75);
    const i4 = idx * 4;
    colorMix[i4] = 0.8;
    colorMix[i4 + 1] = 1.0;
    colorMix[i4 + 2] = 1.0;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = side;
    meta[i4 + 1] = distNorm;
    meta[i4 + 2] = Math.min(1, 0.3 + distNorm * 0.45 + rng() * 0.2);
    meta[i4 + 3] = 1.05 + rng() * 0.9;
  }

  // --- 6. Body (Head, Thorax, Tapered Abdomen) ---
  for (let k = 0; k < nBody; k++, idx++) {
    const part = rng();
    let x = 0;
    let y = 0;
    let z = 0;

    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const rad = Math.cbrt(rng());

    if (part < 0.18) {
      const rx = 0.115 * rad;
      const ry = 0.105 * rad;
      const rz = 0.11 * rad;
      x = Math.sin(phi) * Math.cos(theta) * rx;
      y = 0.62 + Math.cos(phi) * ry;
      z = 0.05 + Math.sin(phi) * Math.sin(theta) * rz;
    } else if (part < 0.56) {
      const rx = 0.135 * rad;
      const ry = 0.29 * rad;
      const rz = 0.145 * rad;
      x = Math.sin(phi) * Math.cos(theta) * rx;
      y = 0.26 + Math.cos(phi) * ry;
      z = 0.03 + Math.sin(phi) * Math.sin(theta) * rz;
    } else {
      const t = rng();
      const taper = (1 - t * 0.68) * (0.85 + 0.15 * Math.sin(t * Math.PI * 7));
      const rTube = 0.105 * taper * Math.sqrt(rng());
      x = Math.cos(theta) * rTube;
      y = -0.02 - t * 0.98;
      z = 0.01 - t * t * 0.09 + Math.sin(theta) * rTube;
    }

    const ringAccent = writeAuxTargets(idx, x, y, z, false);

    const i4 = idx * 4;
    colorMix[i4] = 0.2;
    colorMix[i4 + 1] = 0.35;
    colorMix[i4 + 2] = 0.0;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = 0.0;
    meta[i4 + 1] = 0.0;
    meta[i4 + 2] = rng() * 0.28;
    meta[i4 + 3] = 0.8 + rng() * 0.7;
  }

  // --- 7. Graceful Curved Antennae ---
  for (let k = 0; k < nAntennae; k++, idx++) {
    const side = k & 1 ? 1 : -1;
    const t = Math.pow(rng(), 0.85);
    const pt = evalCubicBezier3D(
      { x: 0.04, y: 0.69, z: 0.07 },
      { x: 0.14, y: 1.02, z: 0.18 },
      { x: 0.28, y: 1.32, z: 0.24 },
      { x: 0.45, y: 1.46, z: 0.26 },
      t
    );

    const bulb = t > 0.92 ? 0.032 : 0.011;
    const x = (pt.x + (rng() - 0.5) * bulb) * side;
    const y = pt.y + (rng() - 0.5) * bulb;
    const z = pt.z + (rng() - 0.5) * bulb;

    const ringAccent = writeAuxTargets(idx, x, y, z, false);

    const i4 = idx * 4;
    colorMix[i4] = t;
    colorMix[i4 + 1] = t > 0.9 ? 1.0 : 0.65;
    colorMix[i4 + 2] = 0.0;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = 0.0;
    meta[i4 + 1] = 0.0;
    meta[i4 + 2] = 0.15 + t * 0.35;
    meta[i4 + 3] = t > 0.9 ? 1.25 : 0.68 + rng() * 0.4;
  }

  // --- 8. Ambient Drifting Stardust Halo ---
  for (; idx < particleCount; idx++) {
    const ang = rng() * Math.PI * 2;
    const elev = (rng() - 0.5) * Math.PI * 0.85;
    const rad = 2.4 + Math.pow(rng(), 0.65) * 4.2;

    const x = Math.cos(ang) * Math.cos(elev) * rad;
    const y = Math.sin(elev) * rad * 0.82;
    const z = Math.sin(ang) * Math.cos(elev) * rad * 0.78;

    const ringAccent = writeAuxTargets(idx, x, y, z, true);

    const i4 = idx * 4;
    colorMix[i4] = rng();
    colorMix[i4 + 1] = rng() > 0.65 ? 0.9 : 0.25;
    colorMix[i4 + 2] = 0.5;
    colorMix[i4 + 3] = ringAccent;

    meta[i4] = 0.0;
    meta[i4 + 1] = 0.0;
    meta[i4 + 2] = rng();
    meta[i4 + 3] = 0.55 + rng() * 1.1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aRing', new THREE.BufferAttribute(ring, 3));
  geometry.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 4));
  geometry.setAttribute('aMeta', new THREE.BufferAttribute(meta, 4));

  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 16);

  return geometry;
}
