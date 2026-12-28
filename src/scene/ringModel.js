import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Sets up a crisp luxury jewelry studio environment (PMREM RoomEnvironment +
 * warm champagne key, soft rose fill, cool diamond rim, and animated glint light).
 */
export function createJewelryStudioLighting(renderer, scene, config, isMobile = false) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const lightRig = new THREE.Group();

  // Warm champagne key light (highlights 18K gold rose petals)
  const keyLight = new THREE.DirectionalLight(
    '#fff2d6',
    isMobile ? config.keyLightIntensity * 1.15 : config.keyLightIntensity
  );
  keyLight.position.set(4.5, 6.2, 5.5);
  lightRig.add(keyLight);

  // Crisp cool-white rim light to spark the diamond crown facets
  const rimLight = new THREE.DirectionalLight('#ffffff', config.rimLightIntensity);
  rimLight.position.set(-2.5, 5.0, -5.5);
  lightRig.add(rimLight);

  // Orbiting close sparkle point light for live diamond facet fire
  const glintLight = new THREE.PointLight('#fff8e6', config.glintLightIntensity, 16, 1.6);
  glintLight.position.set(2.4, 3.2, 3.6);
  lightRig.add(glintLight);

  // Extra fill & bounce lights only on desktop (mobile uses 3 lights for max fragment speed)
  let fillLight = null;
  let bounceLight = null;
  if (!isMobile) {
    fillLight = new THREE.DirectionalLight('#ffd8a8', 1.15);
    fillLight.position.set(-5.0, 2.0, 4.0);
    lightRig.add(fillLight);

    bounceLight = new THREE.DirectionalLight('#c98e46', 0.75);
    bounceLight.position.set(0.0, -5.5, 2.5);
    lightRig.add(bounceLight);
  }

  scene.add(lightRig);

  return {
    lightRig,
    keyLight,
    fillLight,
    rimLight,
    glintLight,
    envTex,
    applyLightSettings(cfg) {
      keyLight.intensity = isMobile ? cfg.keyLightIntensity * 1.15 : cfg.keyLightIntensity;
      rimLight.intensity = cfg.rimLightIntensity;
      glintLight.intensity = cfg.glintLightIntensity;
    },
    update(elapsed, glintSpeed = 0.65) {
      const a = elapsed * glintSpeed;
      glintLight.position.x = Math.cos(a) * 3.2;
      glintLight.position.z = 2.6 + Math.sin(a) * 1.8;
      glintLight.position.y = 2.4 + Math.sin(a * 1.35) * 0.85;
    },
  };
}

/**
 * Loads public/models/ring.glb, extracts ONLY `RING_ROOT`, normalizes its size,
 * and builds a two-level pivot hierarchy:
 *   - ringPivot     : drop position, scale, and camera-facing orientation (X/Y/Z)
 *   - ringSpinNode  : local spin strictly around the rose flower's own center axis (local Y)
 */
export async function loadRingModel(url = './models/ring.glb', initialConfig, isMobile = false) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  const sourceRoot = gltf.scene.getObjectByName('RING_ROOT') || gltf.scene;

  const ringPivot = new THREE.Group();
  ringPivot.name = 'RingShowcasePivot';

  // Inner spin node rotates strictly around the ring's OWN flower axis (local Y)
  const ringSpinNode = new THREE.Group();
  ringSpinNode.name = 'RingOwnAxisSpin';
  ringPivot.add(ringSpinNode);

  const modelHolder = new THREE.Group();
  modelHolder.add(sourceRoot);
  ringSpinNode.add(modelHolder);

  // Normalize scale to ~3.55 world units centered cleanly at (0, 0, 0)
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

  const goldMaterials = [];
  const diamondMaterials = [];
  const otherMaterials = [];
  const seen = new Set();

  sourceRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.frustumCulled = false;

    const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of matList) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);

      const name = (mat.name || '').toLowerCase();
      const isDiamond =
        name.includes('diamond') || (typeof mat.transmission === 'number' && mat.transmission > 0.1);
      const isGold = name.includes('gold');

      const baseColor = mat.color ? mat.color.clone() : new THREE.Color('#ffffff');

      if (isDiamond) {
        diamondMaterials.push({ mat, baseColor });
      } else if (isGold) {
        goldMaterials.push({ mat, baseColor, hasBaseTex: Boolean(mat.map) });
      } else {
        otherMaterials.push({ mat, baseColor });
      }
    }
  });

  const tintColor = new THREE.Color();

  function applyMaterialSettings(cfg) {
    tintColor.set(cfg.goldTint);

    for (const { mat, baseColor, hasBaseTex } of goldMaterials) {
      if (mat.color) {
        // Multiply tint over original baseColor so baked textures & polished 18K both respond naturally
        mat.color.copy(hasBaseTex ? tintColor : baseColor.clone().multiply(tintColor));
      }
      if ('metalness' in mat) mat.metalness = cfg.goldMetalness;
      if ('roughness' in mat) mat.roughness = cfg.goldRoughness;
      if ('envMapIntensity' in mat) mat.envMapIntensity = cfg.goldEnvBoost;
      if ('clearcoat' in mat) {
        mat.clearcoat = cfg.goldClearcoat;
        mat.clearcoatRoughness = 0.08;
      }
      mat.needsUpdate = true;
    }

    for (const { mat, baseColor } of diamondMaterials) {
      if (isMobile) {
        // Mobile fast-path: disable expensive secondary transmission FBO + 3x dispersion lookup!
        // Uses single-pass high-IOR faceted studio cubemap reflections for 60 FPS diamond sparkle.
        if ('transmission' in mat) mat.transmission = 0.0;
        if ('dispersion' in mat) mat.dispersion = 0.0;
        if ('thickness' in mat) mat.thickness = 0.0;
        if ('metalness' in mat) mat.metalness = 0.22;
        if ('roughness' in mat) mat.roughness = 0.0;
        if ('ior' in mat) mat.ior = 2.417;
        if ('envMapIntensity' in mat) mat.envMapIntensity = Math.min(cfg.diamondEnvBoost, 4.2);
        if ('clearcoat' in mat) {
          mat.clearcoat = 1.0;
          mat.clearcoatRoughness = 0.01;
        }
        if ('specularIntensity' in mat) mat.specularIntensity = 1.0;
        if ('emissive' in mat) {
          mat.emissive.copy(baseColor);
          mat.emissiveIntensity = Math.max(0.14, cfg.diamondSparkleGlow);
        }
      } else {
        if ('ior' in mat) mat.ior = cfg.diamondIOR;
        if ('transmission' in mat) mat.transmission = cfg.diamondTransmission;
        if ('roughness' in mat) mat.roughness = cfg.diamondRoughness;
        if ('thickness' in mat) mat.thickness = cfg.diamondThickness;
        if ('dispersion' in mat) mat.dispersion = cfg.diamondDispersion;
        if ('envMapIntensity' in mat) mat.envMapIntensity = cfg.diamondEnvBoost;
        if ('clearcoat' in mat) {
          mat.clearcoat = 1.0;
          mat.clearcoatRoughness = 0.015;
        }
        if ('specularIntensity' in mat) mat.specularIntensity = 1.0;
        if ('emissive' in mat) {
          mat.emissive.copy(baseColor);
          mat.emissiveIntensity = cfg.diamondSparkleGlow;
        }
      }
      mat.needsUpdate = true;
    }

    for (const { mat } of otherMaterials) {
      if ('envMapIntensity' in mat) mat.envMapIntensity = cfg.goldEnvBoost * 0.8;
      mat.needsUpdate = true;
    }
  }

  if (initialConfig) {
    applyMaterialSettings(initialConfig);
  }

  return {
    ringPivot,
    ringSpinNode,
    applyMaterialSettings,
  };
}
