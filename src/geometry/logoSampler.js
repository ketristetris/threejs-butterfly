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
 * Loads public/models/logo.glb once, extracts its 3D triangles, rotates it into
 * front-facing centered XY coordinates (+Z -> left, -Z -> right), and classifies
 * connected mesh islands into:
 *   0 = Left two diagonal sticks
 *   1 = Right butterfly-wing part
 *   2 = Top arc (with strict left-to-right reveal parameter 0..1)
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

  // Compute raw bounding box to center and scale uniformly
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
  const targetWidth = 5.1;
  const scale = targetWidth / widthZ;

  // Front view of logo.glb is from +X looking toward -X:
  //   screenX = -(z - centerZ) * scale   (+Z on left, -Z on right)
  //   screenY =  (y - centerY) * scale
  //   screenZ =  (x - centerX) * scale
  const verts = rawVerts.map(([x, y, z]) => [
    -(z - centerZ) * scale,
    (y - centerY) * scale,
    (x - centerX) * scale,
  ]);

  // Union-Find on welded spatial vertex keys to split connected 3D islands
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

  // Classify each island geometrically:
  //   - Arc: sits high near the top (minY > 0.7) and is horizontally wider than tall
  //   - Left sticks: sit strictly on the left half (centerX < -0.5)
  //   - Right part: sits on the right half (centerX >= -0.5)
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

  // Sort left sticks left-to-right so far-left stick starts slightly ahead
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

  // Precompute triangle areas and sharp/boundary feature edges per group
  const buildGroupSamplerData = (group) => {
    const triangles = [];
    const triCdf = [];
    let totalArea = 0;

    // Track edge adjacency for crisp outline/bevel edge sampling
    const edgeMap = new Map();
    const edgeKey = (ka, kb) => (ka < kb ? `${ka}_${kb}` : `${kb}_${ka}`);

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
        const normal = cross.clone().normalize();

        if (area > 1e-7) {
          totalArea += area;
          triangles.push({ a, b, c });
          triCdf.push(totalArea);
        }

        const triEdges = [
          [ia, ib],
          [ib, ic],
          [ic, ia],
        ];
        for (const [u, v] of triEdges) {
          const ku = vKeys[u];
          const kv = vKeys[v];
          const ek = edgeKey(ku, kv);
          if (!edgeMap.has(ek)) {
            edgeMap.set(ek, { p0: verts[u], p1: verts[v], normals: [normal] });
          } else {
            edgeMap.get(ek).normals.push(normal);
          }
        }
      }
    }

    for (let i = 0; i < triCdf.length; i++) {
      triCdf[i] /= totalArea || 1;
    }

    // Collect boundary edges (1 adjacent tri) and sharp bevel edges (dihedral > 22 deg)
    const edges = [];
    const edgeCdf = [];
    let totalEdgeLen = 0;
    const cosThresh = Math.cos((22 * Math.PI) / 180);

    for (const e of edgeMap.values()) {
      let isSharp = e.normals.length === 1;
      if (!isSharp && e.normals.length >= 2) {
        for (let i = 0; i < e.normals.length && !isSharp; i++) {
          for (let j = i + 1; j < e.normals.length; j++) {
            if (e.normals[i].dot(e.normals[j]) < cosThresh) {
              isSharp = true;
              break;
            }
          }
        }
      }
      if (isSharp) {
        const len = Math.hypot(
          e.p1[0] - e.p0[0],
          e.p1[1] - e.p0[1],
          e.p1[2] - e.p0[2]
        );
        if (len > 1e-5) {
          totalEdgeLen += len;
          edges.push({ p0: e.p0, p1: e.p1 });
          edgeCdf.push(totalEdgeLen);
        }
      }
    }

    for (let i = 0; i < edgeCdf.length; i++) {
      edgeCdf[i] /= totalEdgeLen || 1;
    }

    return { triangles, triCdf, edges, edgeCdf };
  };

  return {
    groups: {
      leftSticks: buildGroupSamplerData(parts.leftSticks),
      rightPart: buildGroupSamplerData(parts.rightPart),
      arc: buildGroupSamplerData(parts.arc),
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

function sampleGroupPoint(groupData, rng, edgeRatio = 0.34) {
  if (groupData.edges.length > 0 && rng() < edgeRatio) {
    const ei = binarySearchCdf(groupData.edgeCdf, rng());
    const e = groupData.edges[ei];
    const t = rng();
    return {
      x: e.p0[0] + (e.p1[0] - e.p0[0]) * t,
      y: e.p0[1] + (e.p1[1] - e.p0[1]) * t,
      z: e.p0[2] + (e.p1[2] - e.p0[2]) * t,
      edge: 1.0,
    };
  }

  const ti = binarySearchCdf(groupData.triCdf, rng());
  const tri = groupData.triangles[ti];
  let r1 = Math.sqrt(rng());
  let r2 = rng();
  const wA = 1 - r1;
  const wB = r1 * (1 - r2);
  const wC = r1 * r2;

  return {
    x: tri.a[0] * wA + tri.b[0] * wB + tri.c[0] * wC,
    y: tri.a[1] * wA + tri.b[1] * wB + tri.c[1] * wC,
    z: tri.a[2] * wA + tri.b[2] * wB + tri.c[2] * wC,
    edge: 0.0,
  };
}

/**
 * Builds an optimized GPU BufferGeometry for the logo.glb particle reveal:
 *  - position (vec3): Target 3D logo point
 *  - aScatter (vec3): Local starting offset / drift direction
 *  - aPart    (vec4): [partId (0=leftSticks, 1=rightPart, 2=arc), revealParam (0..1), edgeWeight, sizeScale]
 *  - aRandom  (vec3): Per-particle random seed triplet
 */
export function createLogoParticleGeometry(logoData, particleCount = 40000) {
  const rng = createRng(99173);
  const { groups, bounds } = logoData;

  const positions = new Float32Array(particleCount * 3);
  const scatter = new Float32Array(particleCount * 3);
  const partAttr = new Float32Array(particleCount * 4);
  const randomAttr = new Float32Array(particleCount * 3);

  // Balanced particle allocation so thin left sticks & arc are super crisp
  const nLeft = Math.floor(particleCount * 0.34);
  const nArc = Math.floor(particleCount * 0.16);
  const nRight = particleCount - nLeft - nArc;

  const leftMinX = bounds.leftSticks.min[0];
  const leftSpanX = bounds.leftSticks.max[0] - leftMinX || 1;
  const leftMinY = bounds.leftSticks.min[1];
  const leftSpanY = bounds.leftSticks.max[1] - leftMinY || 1;

  const rightMinX = bounds.rightPart.min[0];
  const rightSpanX = bounds.rightPart.max[0] - rightMinX || 1;

  const arcMinX = bounds.arc.min[0];
  const arcSpanX = bounds.arc.max[0] - arcMinX || 1;

  let idx = 0;

  // --- 0. Two Leftmost Sticks ---
  for (let k = 0; k < nLeft; k++, idx++) {
    const pt = sampleGroupPoint(groups.leftSticks, rng, 0.38);
    const i3 = idx * 3;
    const i4 = idx * 4;

    positions[i3] = pt.x;
    positions[i3 + 1] = pt.y;
    positions[i3 + 2] = pt.z;

    // Gentle 3D cloud scatter around the left sticks so tiny particles coalesce inward
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const rad = 0.55 + Math.pow(rng(), 0.7) * 2.15;
    scatter[i3] = Math.sin(phi) * Math.cos(theta) * rad - 0.55;
    scatter[i3 + 1] = Math.cos(phi) * rad * 0.85;
    scatter[i3 + 2] = Math.sin(phi) * Math.sin(theta) * rad * 0.85;

    // Organic gradual reveal: slightly earlier on far-left & top-down diagonal flow
    const normX = (pt.x - leftMinX) / leftSpanX;
    const normY = 1.0 - (pt.y - leftMinY) / leftSpanY;
    const revealParam = Math.min(1, Math.max(0, normX * 0.35 + normY * 0.35 + rng() * 0.3));

    partAttr[i4] = 0.0;
    partAttr[i4 + 1] = revealParam;
    partAttr[i4 + 2] = pt.edge;
    partAttr[i4 + 3] = pt.edge > 0.5 ? 0.9 + rng() * 0.65 : 0.6 + rng() * 0.7;

    randomAttr[i3] = rng();
    randomAttr[i3 + 1] = rng();
    randomAttr[i3 + 2] = rng();
  }

  // --- 1. Right Part (Butterfly Wing Motif of logo.glb) ---
  for (let k = 0; k < nRight; k++, idx++) {
    const pt = sampleGroupPoint(groups.rightPart, rng, 0.32);
    const i3 = idx * 3;
    const i4 = idx * 4;

    positions[i3] = pt.x;
    positions[i3 + 1] = pt.y;
    positions[i3 + 2] = pt.z;

    const theta = rng() * Math.PI * 2;
    const rad = 0.35 + Math.pow(rng(), 0.75) * 1.65;
    scatter[i3] = Math.cos(theta) * rad + 0.45;
    scatter[i3 + 1] = Math.sin(theta) * rad;
    scatter[i3 + 2] = (rng() - 0.5) * 1.4;

    const normX = (pt.x - rightMinX) / rightSpanX;
    const revealParam = Math.min(1, Math.max(0, normX * 0.65 + rng() * 0.35));

    partAttr[i4] = 1.0;
    partAttr[i4 + 1] = revealParam;
    partAttr[i4 + 2] = pt.edge;
    partAttr[i4 + 3] = pt.edge > 0.5 ? 0.95 + rng() * 0.7 : 0.62 + rng() * 0.72;

    randomAttr[i3] = rng();
    randomAttr[i3 + 1] = rng();
    randomAttr[i3 + 2] = rng();
  }

  // --- 2. Top Arc (Strict Left-to-Right Reveal) ---
  for (let k = 0; k < nArc; k++, idx++) {
    const pt = sampleGroupPoint(groups.arc, rng, 0.42);
    const i3 = idx * 3;
    const i4 = idx * 4;

    positions[i3] = pt.x;
    positions[i3 + 1] = pt.y;
    positions[i3 + 2] = pt.z;

    // Delicate drift vector right along the arc sweep front
    scatter[i3] = -0.35 + (rng() - 0.5) * 0.35;
    scatter[i3 + 1] = 0.25 + (rng() - 0.5) * 0.55;
    scatter[i3 + 2] = (rng() - 0.5) * 0.65;

    // Strict left (0.0) -> right (1.0) normalized X
    const uArc = Math.min(1, Math.max(0, (pt.x - arcMinX) / arcSpanX));

    partAttr[i4] = 2.0;
    partAttr[i4 + 1] = uArc;
    partAttr[i4 + 2] = pt.edge;
    partAttr[i4 + 3] = pt.edge > 0.5 ? 0.95 + rng() * 0.65 : 0.65 + rng() * 0.65;

    randomAttr[i3] = rng();
    randomAttr[i3 + 1] = rng();
    randomAttr[i3 + 2] = rng();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aPart', new THREE.BufferAttribute(partAttr, 4));
  geometry.setAttribute('aRandom', new THREE.BufferAttribute(randomAttr, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 12);

  return geometry;
}
