import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const ALL_GLB_MODEL_KEYS = [
  // Houses (8)
  'house-a',
  'house-b',
  'house-c',
  'house-d',
  'house-f',
  'house-h',
  'house-m',
  'house-q',
  // Shops (3)
  'shop-a',
  'shop-c',
  'shop-f',
  // Skyline Towers (3)
  'tower-a',
  'tower-c',
  'tower-e',
  // Cars (8)
  'car-sedan',
  'car-sports',
  'car-suv',
  'car-suv-lux',
  'car-van',
  'car-taxi',
  'car-bus',
  'car-ute',
  // Characters (3)
  'char-kid',
  'char-dad',
  'char-teacher',
  // Nature (9)
  'tree-gum',
  'tree-oak',
  'tree-suburban-large',
  'bush',
  'flower-purple',
  'flower-yellow',
  'rock-a',
  'bridge-wood',
  'fence',
  // Train (2)
  'train-front',
  'train-car',
] as const;

export type GlbModelKey = (typeof ALL_GLB_MODEL_KEYS)[number];

export interface GlbCloneOptions {
  targetHeight?: number;
  targetWidth?: number;
  targetLength?: number;
  rotY?: number;
  tintColor?: string;
  foliageTint?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

type SceneWithEnvIntensity = THREE.Scene & {
  environmentIntensity?: number;
};

type DisposableRoomEnvironment = RoomEnvironment & {
  dispose?: () => void;
};

const MODEL_CACHE_BUSTER = 'v6-textured-glb';

const MODEL_KIT_FOLDER: Record<GlbModelKey, string> = {
  'house-a': 'suburban',
  'house-b': 'suburban',
  'house-c': 'suburban',
  'house-d': 'suburban',
  'house-f': 'suburban',
  'house-h': 'suburban',
  'house-m': 'suburban',
  'house-q': 'suburban',
  fence: 'suburban',
  'tree-suburban-large': 'suburban',
  'shop-a': 'commercial',
  'shop-c': 'commercial',
  'shop-f': 'commercial',
  'tower-a': 'commercial',
  'tower-c': 'commercial',
  'tower-e': 'commercial',
  'car-sedan': 'car',
  'car-sports': 'car',
  'car-suv': 'car',
  'car-suv-lux': 'car',
  'car-van': 'car',
  'car-taxi': 'car',
  'car-bus': 'car',
  'car-ute': 'car',
  'char-kid': 'characters',
  'char-dad': 'characters',
  'char-teacher': 'characters',
  'tree-gum': 'nature',
  'tree-oak': 'nature',
  bush: 'nature',
  'flower-purple': 'nature',
  'flower-yellow': 'nature',
  'rock-a': 'nature',
  'bridge-wood': 'nature',
  'train-front': 'train',
  'train-car': 'train',
};
const NON_PAINT_MATERIAL_PATTERN = /glass|window|windshield|tire|tyre|wheel|rubber|light|lamp|chrome|metal|dark|trim|grille|grill|bumper/i;

/**
 * Applies a bright sunlit studio IBL environment using Three.js RoomEnvironment
 * so GLB car paint, windshields, roofs, and architectural details catch crisp reflections.
 */
export function applyStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
): void {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const roomEnv = new RoomEnvironment() as DisposableRoomEnvironment;
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);

  if (scene.environment) {
    scene.environment.dispose();
  }
  scene.environment = envTarget.texture;

  const enhancedScene = scene as SceneWithEnvIntensity;
  enhancedScene.environmentIntensity = 0.65;

  renderer.toneMappingExposure = 1.12;

  roomEnv.dispose?.();
  pmremGenerator.dispose();
}

function isGreenishColor(color: THREE.Color): boolean {
  return color.g > color.r && color.g > color.b;
}

function hasMaterialColor(
  material: THREE.Material,
): material is THREE.Material & { color: THREE.Color } {
  return 'color' in material && material.color instanceof THREE.Color;
}

function isPaintCandidate(material: THREE.Material): boolean {
  if (!hasMaterialColor(material) || material.transparent || material.opacity < 0.95) {
    return false;
  }
  if (material.name && NON_PAINT_MATERIAL_PATTERN.test(material.name)) {
    return false;
  }
  const hsl: THREE.HSL = { h: 0, s: 0, l: 0 };
  material.color.getHSL(hsl);
  return hsl.s > 0.18 && hsl.l > 0.12;
}

function isFallbackTintCandidate(material: THREE.Material): boolean {
  if (!hasMaterialColor(material) || material.transparent || material.opacity < 0.95) {
    return false;
  }
  if (material.name && NON_PAINT_MATERIAL_PATTERN.test(material.name)) {
    return false;
  }
  const hsl: THREE.HSL = { h: 0, s: 0, l: 0 };
  material.color.getHSL(hsl);
  return hsl.l > 0.14;
}

function tintColorPreservingDepth(target: THREE.Color, tint: THREE.Color): void {
  const origHsl: THREE.HSL = { h: 0, s: 0, l: 0 };
  const tintHsl: THREE.HSL = { h: 0, s: 0, l: 0 };
  target.getHSL(origHsl);
  tint.getHSL(tintHsl);
  const lightnessShift = (origHsl.l - 0.45) * 0.3;
  const finalLightness = THREE.MathUtils.clamp(tintHsl.l + lightnessShift, 0.18, 0.85);
  target.setHSL(tintHsl.h, tintHsl.s, finalLightness);
}

function styleSingleMaterial(
  source: THREE.Material,
  needsClone: boolean,
  tintColor: THREE.Color | null,
  foliageTint: THREE.Color | null,
  useFallbackTint: boolean,
): THREE.Material {
  const mat = needsClone ? source.clone() : source;

  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.envMapIntensity = 0.78;
    if (mat.map) {
      mat.map.anisotropy = 16;
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.needsUpdate = true;
    }
  }

  if (hasMaterialColor(mat)) {
    if (foliageTint && isGreenishColor(mat.color)) {
      tintColorPreservingDepth(mat.color, foliageTint);
    } else if (tintColor) {
      const shouldTint = useFallbackTint
        ? isFallbackTintCandidate(mat)
        : isPaintCandidate(mat);
      if (shouldTint) {
        tintColorPreservingDepth(mat.color, tintColor);
      }
    }
  }

  return mat;
}

function hasKeptDescendant(object: THREE.Object3D): boolean {
  if (object.userData.keepWithGlb === true) {
    return true;
  }
  for (const child of object.children) {
    if (hasKeptDescendant(child)) {
      return true;
    }
  }
  return false;
}

function hideNonPreservedChildren(parent: THREE.Object3D, preserveTagged: boolean): void {
  for (const child of parent.children) {
    if (preserveTagged && child.userData.keepWithGlb === true) {
      continue;
    }
    if (preserveTagged && hasKeptDescendant(child)) {
      hideNonPreservedChildren(child, true);
      continue;
    }
    child.visible = false;
  }
}

export class GlbModelLibrary {
  private cache = new Map<GlbModelKey, THREE.Group>();
  private readonly inflight = new Map<GlbModelKey, Promise<void>>();
  private readonly loader = new GLTFLoader();

  public has(key: GlbModelKey): boolean {
    return this.cache.has(key);
  }

  public async preloadKeys(keys: GlbModelKey[]): Promise<void> {
    const uniqueKeys = Array.from(new Set(keys));
    await Promise.all(uniqueKeys.map((key) => this.loadSingle(key)));
  }

  private loadSingle(key: GlbModelKey): Promise<void> {
    if (this.cache.has(key)) {
      return Promise.resolve();
    }

    const existing = this.inflight.get(key);
    if (existing) {
      return existing;
    }

    const folder = MODEL_KIT_FOLDER[key];
    const url = `/assets/models/${folder}/${key}.glb?v=${MODEL_CACHE_BUSTER}`;
    const task = this.loader
      .loadAsync(url)
      .then((gltf) => {
        const root = gltf.scene;
        root.name = `glb-template-${key}`;
        this.cache.set(key, root);
      })
      .catch((error: unknown) => {
        console.warn(`[GlbModelLibrary] Failed to preload "${key}" from ${url}:`, error);
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, task);
    return task;
  }

  public clone(key: GlbModelKey, opts?: GlbCloneOptions): THREE.Group | null {
    const template = this.cache.get(key);
    if (!template) {
      return null;
    }

    const wrapper = new THREE.Group();
    wrapper.name = `glb-${key}`;

    // Use SkeletonUtils.clone so rigged SkinnedMesh characters (char-kid, char-dad, char-teacher)
    // keep intact skeleton bindings and NEVER collapse into a dot!
    const model = cloneSkeleton(template);
    if (opts?.rotY !== undefined) {
      model.rotation.y = opts.rotY;
    }
    wrapper.add(model);

    // Ensure SkinnedMesh never gets erroneously frustum-culled
    model.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) {
        node.frustumCulled = false;
      }
    });

    const castShadow = opts?.castShadow ?? true;
    const receiveShadow = opts?.receiveShadow ?? true;
    const tintColor = opts?.tintColor ? new THREE.Color(opts.tintColor) : null;
    const foliageTint = opts?.foliageTint ? new THREE.Color(opts.foliageTint) : null;
    const needsMaterialClone = tintColor !== null || foliageTint !== null;

    let useFallbackTint = false;
    if (tintColor !== null) {
      let foundPaintMaterial = false;
      model.traverse((node) => {
        if (foundPaintMaterial || !(node instanceof THREE.Mesh)) {
          return;
        }
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const mat of materials) {
          if (mat && isPaintCandidate(mat)) {
            foundPaintMaterial = true;
            break;
          }
        }
      });
      useFallbackTint = !foundPaintMaterial;
    }

    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) {
        return;
      }
      node.castShadow = castShadow;
      node.receiveShadow = receiveShadow;

      if (Array.isArray(node.material)) {
        node.material = node.material.map((mat) =>
          styleSingleMaterial(mat, needsMaterialClone, tintColor, foliageTint, useFallbackTint),
        );
      } else if (node.material) {
        node.material = styleSingleMaterial(
          node.material,
          needsMaterialClone,
          tintColor,
          foliageTint,
          useFallbackTint,
        );
      }
    });

    wrapper.updateMatrixWorld(true);
    const initialBox = new THREE.Box3().setFromObject(wrapper);
    if (!initialBox.isEmpty()) {
      const size = new THREE.Vector3();
      initialBox.getSize(size);

      let uniformScale = 1;
      if (opts?.targetHeight !== undefined && opts.targetHeight > 0 && size.y > 1e-5) {
        uniformScale = opts.targetHeight / size.y;
      } else if (opts?.targetLength !== undefined && opts.targetLength > 0 && size.z > 1e-5) {
        uniformScale = opts.targetLength / size.z;
      } else if (opts?.targetWidth !== undefined && opts.targetWidth > 0 && size.x > 1e-5) {
        uniformScale = opts.targetWidth / size.x;
      }

      if (uniformScale !== 1) {
        model.scale.multiplyScalar(uniformScale);
      }

      wrapper.updateMatrixWorld(true);
      const finalBox = new THREE.Box3().setFromObject(wrapper);
      if (!finalBox.isEmpty()) {
        const center = new THREE.Vector3();
        finalBox.getCenter(center);
        model.position.x -= center.x;
        model.position.z -= center.z;
        model.position.y -= finalBox.min.y;
        wrapper.updateMatrixWorld(true);
      }
    }

    return wrapper;
  }

  public replaceGroupVisuals(
    targetGroup: THREE.Group,
    key: GlbModelKey,
    opts?: GlbCloneOptions,
    preserveTagged = true,
  ): boolean {
    const glbModel = this.clone(key, opts);
    if (!glbModel) {
      return false;
    }

    for (let i = targetGroup.children.length - 1; i >= 0; i -= 1) {
      const child = targetGroup.children[i];
      if (child.userData.isGlbVisual === true) {
        targetGroup.remove(child);
      }
    }

    hideNonPreservedChildren(targetGroup, preserveTagged);

    glbModel.userData.isGlbVisual = true;
    targetGroup.add(glbModel);
    return true;
  }

  private getAlignZRotation(key: GlbModelKey): number {
    const template = this.cache.get(key);
    if (!template) {
      return 0;
    }
    template.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(template);
    if (box.isEmpty()) {
      return 0;
    }
    const size = new THREE.Vector3();
    box.getSize(size);
    return size.x > size.z * 1.15 ? Math.PI / 2 : 0;
  }

  public buildTrainConsist(targetCarLength = 10): THREE.Group | null {
    if (!this.cache.has('train-front') || !this.cache.has('train-car')) {
      return null;
    }

    const frontRotY = this.getAlignZRotation('train-front');
    const carRotY = this.getAlignZRotation('train-car');

    const frontCar = this.clone('train-front', {
      targetLength: targetCarLength,
      rotY: frontRotY,
    });
    if (!frontCar) {
      return null;
    }

    const carriages: THREE.Group[] = [frontCar];
    for (let i = 0; i < 3; i += 1) {
      const car = this.clone('train-car', {
        targetLength: targetCarLength,
        rotY: carRotY,
      });
      if (!car) {
        return null;
      }
      carriages.push(car);
    }

    const consist = new THREE.Group();
    consist.name = 'sydney-train-consist';

    const frontBox = new THREE.Box3().setFromObject(frontCar);
    const frontSize = new THREE.Vector3();
    frontBox.getSize(frontSize);

    const gap = Math.max(0.18, targetCarLength * 0.032);
    const pitch = targetCarLength + gap;
    const leadOffset = ((carriages.length - 1) * pitch) / 2;

    const couplerWidth = Math.max(0.4, frontSize.x * 0.62);
    const couplerHeight = Math.max(0.5, frontSize.y * 0.56);
    const couplerGeom = new THREE.BoxGeometry(couplerWidth, couplerHeight, gap * 1.5);
    const couplerMat = new THREE.MeshStandardMaterial({
      color: 0x262b33,
      roughness: 0.85,
      metalness: 0.15,
      envMapIntensity: 0.6,
    });

    carriages.forEach((car, index) => {
      const carZ = leadOffset - index * pitch;
      car.position.z = carZ;
      consist.add(car);

      if (index < carriages.length - 1) {
        const coupler = new THREE.Mesh(couplerGeom, couplerMat);
        coupler.position.set(0, Math.max(0.35, frontSize.y * 0.42), carZ - pitch * 0.5);
        coupler.castShadow = true;
        coupler.receiveShadow = true;
        consist.add(coupler);
      }
    });

    return consist;
  }

  public buildBroadBrimHat(): THREE.Group {
    const hat = new THREE.Group();
    hat.name = 'epping-broad-brim-hat';
    hat.userData.keepWithGlb = true;
    hat.position.set(0, 1.72, 0);
    hat.scale.setScalar(1.45);

    const navyMat = new THREE.MeshStandardMaterial({
      color: 0x162d59,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.7,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf2b705,
      roughness: 0.52,
      metalness: 0.1,
      envMapIntensity: 0.75,
    });

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.29, 0.022, 20), navyMat);
    brim.position.y = 0.011;

    const brimTrim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.008, 8, 24), goldMat);
    brimTrim.rotation.x = Math.PI / 2;
    brimTrim.position.y = 0.005;

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.165, 0.115, 18), navyMat);
    crown.position.y = 0.072;

    const crownTop = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.135, 0.02, 18), navyMat);
    crownTop.position.y = 0.136;

    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.17, 0.032, 18), goldMat);
    ribbon.position.y = 0.038;

    const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.008, 12), goldMat);
    crest.rotation.x = Math.PI / 2;
    crest.position.set(0, 0.078, 0.153);

    const parts = [brim, brimTrim, crown, crownTop, ribbon, crest];
    for (const part of parts) {
      part.castShadow = true;
      part.receiveShadow = true;
      part.userData.keepWithGlb = true;
      hat.add(part);
    }

    return hat;
  }
}
