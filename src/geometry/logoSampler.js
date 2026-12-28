import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

function createRng(seed = 88421) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Loads public/models/logo.glb once, rotates it into front-facing centered XY
 * coordinates (+Z -> left, -Z -> right), and classifies connected 3D islands into:
 *   0 = Left two diagonal sticks
 *   1 = Right butterfly wing part of the logo
 *   2 = Top arc (strict left-to-right reveal parameter 0..1)
 */
export async function loadLogoMeshData(url = './models/logo.glb') {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  const rawVerts = [];
  const rawTris = [];

  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geom = obj.geometry;
    const posAttr = geom.attributes.position;
    if (!posAttr) return;

    const baseOffset = rawVerts.length;
    for (let i = 0; i < posAttr.count; i++) {
      rawVerts.push([posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)]);
    }

    const index = geom.index;
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        rawTris.push([
          baseOffset + index.getX(i),
          baseOffset + index.getX(i + 1),
          baseOffset + index.getX(i + 2),
        ]);
      }
    } else {
      for (let i = 0; i < posAttr.count; i += 3) {
        rawTris.push([baseOffset + i, baseOffset + i + 1, baseOffset + i + 2]);
      }
    }
  });

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const [x, y, z] of rawVerts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const widthZ = maxZ - minZ || 1;
  const targetWidth = 5.2;
  const scale = targetWidth / widthZ;

  const verts = rawVerts.map(([x, y, z]) => [
    -(z - centerZ) * scale,
    (y - centerY) * scale,
    (x - centerX) * scale,
  ]);

  const keyMap = new Map();
  const vKeys = verts.map((v) => {
    const k = `${Math.round(v[0] * 1000)},${Math.round(v[1] * 1000)},${Math.round(v[2] * 1000)}`;
    if (!keyMap.has(k)) keyMap.set(k, keyMap.size);
    return keyMap.get(k);
  });

  const parent = Array.from({ length: keyMap.size }, (_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (const [a, b, c] of rawTris) {
    unite(vKeys[a], vKeys[b]);
    unite(vKeys[b], vKeys[c]);
  }

  const islandMap = new Map();
  for (const tri of rawTris) {
    const root = find(vKeys[tri[0]]);
    if (!islandMap.has(root)) {
      islandMap.set(root, {
        tris: [],
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
      });
    }
    const island = islandMap.get(root);
    island.tris.push(tri);
    for (const vi of tri) {
      const p = verts[vi];
      for (let k = 0; k < 3; k++) {
        if (p[k] < island.min[k]) island.min[k] = p[k];
        if (p[k] > island.max[k]) island.max[k] = p[k];
      }
    }
  }

  const islands = [...islandMap.values()];

  const parts = {
    leftSticks: [],
    rightPart: [],
    arc: [],
  };

  for (const isl of islands) {
    const cx = (isl.min[0] + isl.max[0]) * 0.5;
    const spanX = isl.max[0] - isl.min[0];
    const spanY = isl.max[1] - isl.min[1];

    if (isl.min[1] > 0.7 && spanX > spanY * 1.4) {
      parts.arc.push(isl);
    } else if (cx < -0.5) {
      parts.leftSticks.push(isl);
    } else {
      parts.rightPart.push(isl);
    }
  }

  parts.leftSticks.sort((a, b) => a.min[0] - b.min[0]);

  const computeGroupBounds = (group) => {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const isl of group) {
      for (let k = 0; k < 3; k++) {
        if (isl.min[k] < min[k]) min[k] = isl.min[k];
        if (isl.max[k] > max[k]) max[k] = isl.max[k];
      }
    }
    return {
      min,
      max,
      center: [
        (min[0] + max[0]) * 0.5,
        (min[1] + max[1]) * 0.5,
        (min[2] + max[2]) * 0.5,
      ],
    };
  };

  const bounds = {
    leftSticks: computeGroupBounds(parts.leftSticks),
    rightPart: computeGroupBounds(parts.rightPart),
    arc: computeGroupBounds(parts.arc),
  };

  const buildSurfaceSamplerData = (group) => {
    const triangles = [];
    const triCdf = [];
    let totalArea = 0;

    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const cross = new THREE.Vector3();

    for (const isl of group) {
      for (const [ia, ib, ic] of isl.tris) {
        const a = verts[ia];
        const b = verts[ib];
        const c = verts[ic];

        ab.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        ac.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
        cross.crossVectors(ab, ac);
        const area = 0.5 * cross.length();

        if (area > 1e-7) {
          totalArea += area;
          triangles.push({ a, b, c });
          triCdf.push(totalArea);
        }
      }
    }

    for (let i = 0; i < triCdf.length; i++) {
      triCdf[i] /= totalArea || 1;
    }

    return { triangles, triCdf, totalArea };
  };

  return {
    groups: {
      leftSticks: buildSurfaceSamplerData(parts.leftSticks),
      rightPart: buildSurfaceSamplerData(parts.rightPart),
      arc: buildSurfaceSamplerData(parts.arc),
    },
    bounds,
  };
}

function binarySearchCdf(cdf, u) {
  let lo = 0;
  let hi = cdf.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cdf[mid] < u) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function sampleSoftSurfacePoint(groupData, rng, softJitter = 0.032) {
  const ti = binarySearchCdf(groupData.triCdf, rng());
  const tri = groupData.triangles[ti];
  const r1 = Math.sqrt(rng());
  const r2 = rng();
  const wA = 1 - r1;
  const wB = r1 * (1 - r2);
  const wC = r1 * r2;

  const jx = (rng() + rng() - 1) * softJitter;
  const jy = (rng() + rng() - 1) * softJitter;
  const jz = (rng() + rng() - 1) * softJitter * 1.3;

  return {
    x: tri.a[0] * wA + tri.b[0] * wB + tri.c[0] * wC + jx,
    y: tri.a[1] * wA + tri.b[1] * wB + tri.c[1] * wC + jy,
    z: tri.a[2] * wA + tri.b[2] * wB + tri.c[2] * wC + jz,
  };
}

/**
 * Builds an optimized GPU BufferGeometry for the logo.glb magic-sand stream reveal:
 *  - position (vec3): Softly jittered 3D logo point (no hard edges)
 *  - aScatter (vec3): Tight grouped ribbon-stream offset (NOT a spherical ball!)
 *  - aPart    (vec4): [partId (0=leftSticks, 1=rightButterfly, 2=arc), revealParam (0..1), sparkleWeight, sizeScale]
 *  - aRandom  (vec3): Per-particle random seeds for noise, twinkle, and micro-variation
 */
export function createLogoParticleGeometry(
  logoData,
  particleCount = 54000,
  arcDensityScale = 1.0
) {
  const rng = createRng(99173);
  const { groups, bounds } = logoData;

  const positions = new Float32Array(particleCount * 3);
  const scatter = new Float32Array(particleCount * 3);
  const disperse = new Float32Array(particleCount * 3);
  const partAttr = new Float32Array(particleCount * 4);
  const randomAttr = new Float32Array(particleCount * 3);

  // Fill 3-arm cosmic spiral stardust cloud target for smooth Logo -> Disperse transition
  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    const arm = i % 3;
    const armAngle = (arm / 3) * Math.PI * 2;
    const rad = 2.2 + Math.pow(rng(), 0.72) * 8.4;
    const swirl = rad * 0.5 + armAngle + (rng() - 0.5) * 1.2;
    const spreadY = (rng() - 0.5) * (2.6 + rad * 0.34);
    const radialJitter = (rng() - 0.5) * 1.4;

    disperse[i3] = Math.cos(swirl) * (rad + radialJitter);
    disperse[i3 + 1] = spreadY + Math.sin(swirl * 1.5) * 0.85;
    disperse[i3 + 2] = Math.sin(swirl) * (rad + radialJitter) * 0.82 - 0.4;
  }

  // Allocate strictly proportional to real 3D surface area so sticks, butterfly,
  // and arc share identical particle density per square unit (arcDensityScale = 1.0)
  const areaLeft = groups.leftSticks.totalArea || 1;
  const areaRight = groups.rightPart.totalArea || 1;
  const areaArc = (groups.arc.totalArea || 0.2) * Math.max(0.1, arcDensityScale);
  const sumArea = areaLeft + areaRight + areaArc;

  const nLeft = Math.round(particleCount * (areaLeft / sumArea));
  const nArc = Math.round(particleCount * (areaArc / sumArea));
  const nRight = Math.max(0, particleCount - nLeft - nArc);

  const leftMinX = bounds.leftSticks.min[0];
  const leftSpanX = bounds.leftSticks.max[0] - leftMinX || 1;
  const leftMinY = bounds.leftSticks.min[1];
  const leftSpanY = bounds.leftSticks.max[1] - leftMinY || 1;

  const rightMinX = bounds.rightPart.min[0];
  const rightSpanX = bounds.rightPart.max[0] - rightMinX || 1;
  const rightMinY = bounds.rightPart.min[1];
  const rightSpanY = bounds.rightPart.max[1] - rightMinY || 1;

  const arcMinX = bounds.arc.min[0];
  const arcSpanX = bounds.arc.max[0] - arcMinX || 1;

  let idx = 0;

  const sampleSparkle = () => {
    const r = rng();
    return r > 0.82 ? 0.65 + rng() * 0.35 : Math.pow(r, 2.2) * 0.45;
  };

  // --- 0. Two Leftmost Sticks (poured as a grouped ribbon stream from upper-left) ---
  for (let k = 0; k < nLeft; k++, idx++) {
    const pt = sampleSoftSurfacePoint(groups.leftSticks, rng, 0.032);
    const i3 = idx * 3;
    const i4 = idx * 4;

    positions[i3] = pt.x;
    positions[i3 + 1] = pt.y;
    positions[i3 + 2] = pt.z;

    // Tight cross-section around a narrow sand stream (NOT a wide sphere!)
    // Flows down-right along the diagonal stroke direction from (-2.4, +1.8)
    const tubeAng = rng() * Math.PI * 2;
    const tubeR = Math.pow(rng(), 0.75) * 0.24;
    const streamTrail = 0.6 + rng() * 0.9; // Elongated along stream direction
    scatter[i3] = -1.35 * streamTrail + Math.cos(tubeAng) * tubeR;
    scatter[i3 + 1] = 1.55 * streamTrail + Math.sin(tubeAng) * tubeR;
    scatter[i3 + 2] = (rng() + rng() - 1) * 0.28;

    // Cohesive top-to-bottom progression so grains travel together as one ribbon
    const normY = 1.0 - (pt.y - leftMinY) / leftSpanY;
    const normX = (pt.x - leftMinX) / leftSpanX;
    const revealParam = Math.min(1, Math.max(0, normY * 0.72 + normX * 0.14 + rng() * 0.14));
    const sparkle = sampleSparkle();

    partAttr[i4] = 0.0;
    partAttr[i4 + 1] = revealParam;
    partAttr[i4 + 2] = sparkle;
    partAttr[i4 + 3] = 0.55 + rng() * 0.85 + sparkle * 0.45;

    randomAttr[i3] = rng();
    randomAttr[i3 + 1] = rng();
    randomAttr[i3 + 2] = rng();
  }

  // --- 1. Right Part of logo.glb (Butterfly Wing pouring in as a grouped sand ribbon from the right) ---
  for (let k = 0; k < nRight; k++, idx++) {
    const pt = sampleSoftSurfacePoint(groups.rightPart, rng, 0.036);
    const i3 = idx * 3;
    const i4 = idx * 4;

    positions[i3] = pt.x;
    positions[i3 + 1] = pt.y;
    positions[i3 + 2] = pt.z;

    // Tightly grouped ribbon cross-section instead of a spherical cloud!
    // Funnel all right-wing grains into a cohesive flowing horizontal stream from the right
    const tubeAng = rng() * Math.PI * 2;
    const tubeR = Math.pow(rng(), 0.8) * 0.28;
    const normX = (pt.x - rightMinX) / rightSpanX;
    const normY = (pt.y - rightMinY) / rightSpanY;

    // Compress Y toward the stream centerline (y ~ 0.15) while flying so it genuinely looks like a ribbon!
    const pullToStreamY = (0.18 - pt.y) * 0.68;
    scatter[i3] = (0.25 + normX * 0.65) * 0.65 + Math.cos(tubeAng) * tubeR * 0.7;
    scatter[i3 + 1] = pullToStreamY + Math.sin(tubeAng) * tubeR;
    scatter[i3 + 2] = (rng() + rng() - 1) * 0.26;

    // Grouped wave from inner stem / upper edge outward with small organic stagger
    const revealParam = Math.min(1, Math.max(0, normX * 0.62 + (1 - normY) * 0.20 + rng() * 0.18));
    const sparkle = sampleSparkle();

    partAttr[i4] = 1.0;
    partAttr[i4 + 1] = revealParam;
    partAttr[i4 + 2] = sparkle;
    partAttr[i4 + 3] = 0.55 + rng() * 0.9 + sparkle * 0.5;

    randomAttr[i3] = rng();
    randomAttr[i3 + 1] = rng();
    randomAttr[i3 + 2] = rng();
  }

  // --- 2. Top Arc (Flows simultaneously with the two left sticks from the SAME upper-left stream!) ---
  for (let k = 0; k < nArc; k++, idx++) {
    const pt = sampleSoftSurfacePoint(groups.arc, rng, 0.028);
    const i3 = idx * 3;
    const i4 = idx * 4;

    positions[i3] = pt.x;
    positions[i3 + 1] = pt.y;
    positions[i3 + 2] = pt.z;

    // Identical upper-left diagonal sand-ribbon vector as the two left sticks
    // so the sticks + arc form one cohesive letter V together
    const tubeAng = rng() * Math.PI * 2;
    const tubeR = Math.pow(rng(), 0.75) * 0.22;
    const streamTrail = 0.6 + rng() * 0.9;
    scatter[i3] = -1.35 * streamTrail + Math.cos(tubeAng) * tubeR;
    scatter[i3 + 1] = 1.55 * streamTrail + Math.sin(tubeAng) * tubeR;
    scatter[i3 + 2] = (rng() + rng() - 1) * 0.26;

    // Smooth left -> right progression synced with the top of the left sticks
    const uArc = Math.min(1, Math.max(0, (pt.x - arcMinX) / arcSpanX * 0.82 + rng() * 0.18));
    const sparkle = sampleSparkle();

    partAttr[i4] = 2.0;
    partAttr[i4 + 1] = uArc;
    partAttr[i4 + 2] = sparkle;
    partAttr[i4 + 3] = 0.55 + rng() * 0.85 + sparkle * 0.45;

    randomAttr[i3] = rng();
    randomAttr[i3 + 1] = rng();
    randomAttr[i3 + 2] = rng();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aDisperse', new THREE.BufferAttribute(disperse, 3));
  geometry.setAttribute('aPart', new THREE.BufferAttribute(partAttr, 4));
  geometry.setAttribute('aRandom', new THREE.BufferAttribute(randomAttr, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 18);

  return geometry;
}
