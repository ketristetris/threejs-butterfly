import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Sets up a crisp luxury jewelry studio environment (PMREM RoomEnvironment +
 * warm champagne key, soft rose fill, cool diamond rim, and animated glint light).
 */
export function createJewelryStudioLighting(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const lightRig = new THREE.Group();

  // Warm champagne key light (highlights 18K gold rose petals)
  const keyLight = new THREE.DirectionalLight('#fff2d6', 2.4);
  keyLight.position.set(4.5, 6.2, 5.5);
  lightRig.add(keyLight);

  // Soft warm amber fill light from left-front
  const fillLight = new THREE.DirectionalLight('#ffd8a8', 1.15);
  fillLight.position.set(-5.0, 2.0, 4.0);
  lightRig.add(fillLight);

  // Crisp cool-white rim light to spark the diamond crown facets
  const rimLight = new THREE.DirectionalLight('#ffffff', 2.0);
  rimLight.position.set(-2.5, 5.0, -5.5);
  lightRig.add(rimLight);

  // Subtle upward bounce light so underside of shank never goes pitch black
  const bounceLight = new THREE.DirectionalLight('#c98e46', 0.75);
  bounceLight.position.set(0.0, -5.5, 2.5);
  lightRig.add(bounceLight);

  // Orbiting close sparkle point light for live diamond facet fire
  const glintLight = new THREE.PointLight('#fff8e6', 6.5, 16, 1.6);
  glintLight.position.set(2.4, 3.2, 3.6);
  lightRig.add(glintLight);

  scene.add(lightRig);

  return {
    lightRig,
    glintLight,
    envTex,
    update(elapsed) {
      glintLight.position.x = Math.cos(elapsed * 0.65) * 3.2;
      glintLight.position.z = 2.6 + Math.sin(elapsed * 0.65) * 1.8;
      glintLight.position.y = 2.8 + Math.sin(elapsed * 0.9) * 0.7;
    },
  };
}

/**
 * Loads public/models/ring.glb, extracts ONLY the ring node (`RING_ROOT` if present),
 * normalizes its size to ~3.6 world units centered at origin, and tunes metallic gold
 * & transmissive diamond materials for photorealistic real-time rendering.
 */
export async function loadRingModel(url = './models/ring.glb', envIntensity = 1.45) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  // Extract strictly the ring root (ignores any stray lights/cameras/backdrop if ever present)
  const sourceRoot = gltf.scene.getObjectByName('RING_ROOT') || gltf.scene;
  const ringPivot = new THREE.Group();
  ringPivot.name = 'RingShowcasePivot';

  // Keep a clean inner container so outer pivot handles drop/float/spin cleanly
  const modelHolder = new THREE.Group();
  modelHolder.add(sourceRoot);
  ringPivot.add(modelHolder);

  // Compute exact world bounding box and normalize to ~3.6 units centered at (0, 0, 0)
  modelHolder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(modelHolder);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const targetSize = 3.55;
  const normScale = targetSize / maxDim;

  sourceRoot.position.sub(center);
  modelHolder.scale.setScalar(normScale);

  const materials = [];

  // Tune PBR materials for luxury 18K gold + sparkling diamonds
  sourceRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.frustumCulled = false;

    const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of matList) {
      if (!mat) continue;
      const name = (mat.name || '').toLowerCase();
      const isDiamond = name.includes('diamond') || (mat.transmission && mat.transmission > 0.1);

      if (isDiamond) {
        mat.envMapIntensity = envIntensity * 1.65;
        mat.roughness = 0.0;
        mat.ior = 2.417; // Real diamond refractive index
        if ('clearcoat' in mat) {
          mat.clearcoat = 1.0;
          mat.clearcoatRoughness = 0.02;
        }
        if ('specularIntensity' in mat) {
          mat.specularIntensity = 1.0;
        }
      } else {
        mat.envMapIntensity = envIntensity;
      }

      mat.needsUpdate = true;
      materials.push({ mat, isDiamond });
    }
  });

  function setEnvIntensity(val) {
    for (const { mat, isDiamond } of materials) {
      mat.envMapIntensity = isDiamond ? val * 1.65 : val;
    }
  }

  return {
    ringPivot,
    setEnvIntensity,
  };
}
