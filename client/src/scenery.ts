import * as THREE from 'three';

export interface EppingSceneryController {
  update: (elapsedSec: number, dt: number) => void;
}

interface Rect2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface HouseSpec {
  x: number;
  z: number;
  rotY: number;
  style: 0 | 1 | 2;
  width: number;
  depth: number;
  hasSolar: boolean;
  hasShed: boolean;
  hasHillsHoist: boolean;
}

interface TowerSpec {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotY: number;
  tone: number;
  hasBalconies: boolean;
}

interface CockatooAgent {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  orbitCenterX: number;
  orbitCenterZ: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  bobAmp: number;
  speed: number;
  angleOffset: number;
  flapPhase: number;
  flapRate: number;
  glideOffset: number;
}

const WORLD_CENTER_X = 26;
const WORLD_CENTER_Z = -35;

/**
 * Deterministic PRNG (Mulberry32) so the suburb layout is lush yet reproducible.
 */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Core exclusion zones matching Epping Safe Walk roads, footpaths, rail corridor,
 * existing houses/shops, school gate, and new feature footprints.
 */
const BASE_EXCLUDED_RECTS: Rect2D[] = [
  // Home & Oxford South footpath + houses
  { minX: 28, maxX: 83, minZ: 48, maxZ: 85 },
  // Oxford North shops & houses + road corridor
  { minX: -14, maxX: 74, minZ: 37, maxZ: 66 },
  // Epping Station rail corridor (keep 100% clear of trees/buildings)
  { minX: -35, maxX: -16, minZ: -185, maxZ: 125 },
  // Pembroke St N-S road & footpath
  { minX: -15, maxX: 13, minZ: -35, maxZ: 67 },
  // Pembroke St E-W turn & footpath
  { minX: -15, maxX: 57, minZ: -35, maxZ: -17 },
  // Epping Oval / Devlins Creek footpath & Norfolk Rd
  { minX: 37, maxX: 58, minZ: -154, maxZ: -17 },
  // Epping Public School gate & main building + west campus enrichment
  { minX: -15, maxX: 40, minZ: -159, maxZ: -121 },
  // Epping Oval turf, pavilion & playground
  { minX: 59, maxX: 93, minZ: -88, maxZ: -30 },
  // Devlins Creek water channel
  { minX: 20, maxX: 34, minZ: -87, maxZ: -41 },
  // Epping Town Centre towers footprint
  { minX: -78, maxX: -40, minZ: -38, maxZ: 78 },
];

function isPointClear(x: number, z: number, rects: Rect2D[], margin = 1.5): boolean {
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (
      x >= r.minX - margin &&
      x <= r.maxX + margin &&
      z >= r.minZ - margin &&
      z <= r.maxZ + margin
    ) {
      return false;
    }
  }
  return true;
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

function createTowerFacadeTexture(warmTint: number): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 512);
  if (ctx) {
    ctx.fillStyle = warmTint > 0.5 ? '#dcd3c4' : '#d0d7dd';
    ctx.fillRect(0, 0, 256, 512);

    const rows = 16;
    const cols = 6;
    const rowH = 512 / rows;
    const colW = 256 / cols;

    for (let r = 0; r < rows; r += 1) {
      ctx.fillStyle = warmTint > 0.5 ? '#c7baa5' : '#b7c2cb';
      ctx.fillRect(0, r * rowH, 256, 5);

      for (let c = 0; c < cols; c += 1) {
        const wx = c * colW + 4;
        const wy = r * rowH + 7;
        const ww = colW - 8;
        const wh = rowH - 11;

        const litHash = ((r * 13 + c * 7 + Math.round(warmTint * 31)) % 11) / 11;
        const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        if (litHash > 0.72) {
          // Sunlit warm apartment glow
          grad.addColorStop(0, '#9fc7dc');
          grad.addColorStop(0.55, '#d9e7ec');
          grad.addColorStop(1, '#f4dfba');
        } else {
          // Crisp Sydney blue sky reflection
          grad.addColorStop(0, '#4c738f');
          grad.addColorStop(0.5, '#6e9bb8');
          grad.addColorStop(1, '#98bfd6');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(wx, wy, ww, wh);

        ctx.strokeStyle = 'rgba(255, 252, 245, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createHeritageBrickTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  if (ctx) {
    ctx.fillStyle = '#c8b6a2';
    ctx.fillRect(0, 0, 256, 256);

    const brickH = 16;
    const brickW = 32;
    const palette = ['#a44a38', '#b05540', '#994333', '#b86048', '#8f3f30'];

    for (let row = 0; row < 16; row += 1) {
      const offset = (row % 2) * (brickW * 0.5);
      for (let col = -1; col <= 8; col += 1) {
        const idx = Math.abs(row * 5 + col * 3) % palette.length;
        ctx.fillStyle = palette[idx];
        ctx.fillRect(col * brickW + offset + 1, row * brickH + 1, brickW - 2, brickH - 2);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createWeatherboardTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(128, 128);
  if (ctx) {
    ctx.fillStyle = '#f3ebd8';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 10) {
      ctx.fillStyle = 'rgba(145, 132, 110, 0.24)';
      ctx.fillRect(0, y + 8, 128, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(0, y, 128, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createOvalTurfTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 512);
  if (ctx) {
    ctx.fillStyle = '#4f9a44';
    ctx.fillRect(0, 0, 512, 512);

    // Mowed lawn stripes
    const stripeCount = 16;
    const stripeW = 512 / stripeCount;
    for (let i = 0; i < stripeCount; i += 1) {
      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(130, 200, 96, 0.28)';
        ctx.fillRect(i * stripeW, 0, stripeW, 512);
      }
    }

    // Crisp white oval boundary line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(256, 256, 224, 224, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Inner cricket fielding circle
    ctx.save();
    ctx.setLineDash([12, 12]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(256, 256, 130, 130, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCourtTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 320);
  if (ctx) {
    ctx.fillStyle = '#2d6a9f';
    ctx.fillRect(0, 0, 512, 320);

    ctx.fillStyle = '#3c85b8';
    ctx.fillRect(24, 20, 464, 280);

    ctx.fillStyle = '#2a9d8f';
    ctx.fillRect(24, 112, 92, 96);
    ctx.fillRect(396, 112, 92, 96);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(24, 20, 464, 280);

    ctx.beginPath();
    ctx.moveTo(256, 20);
    ctx.lineTo(256, 300);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(256, 160, 38, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeRect(24, 112, 92, 96);
    ctx.strokeRect(396, 112, 92, 96);

    ctx.beginPath();
    ctx.arc(116, 160, 34, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(396, 160, 34, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(46, 160, 108, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(466, 160, 108, Math.PI * 0.56, Math.PI * 1.44);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterShimmerTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#3a8ea5');
    grad.addColorStop(0.5, '#59b5c9');
    grad.addColorStop(1, '#3a8ea5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 48; i += 1) {
      const rx = ((i * 53) % 220) + 18;
      const ry = (i * 37) % 256;
      const rw = 16 + (i % 4) * 8;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(235, 252, 255, 0.36)' : 'rgba(180, 236, 245, 0.24)';
      ctx.beginPath();
      ctx.ellipse(rx, ry, rw, 3.2, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 5);
  return tex;
}

function createJacarandaCarpetTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const rng = createRng(99123);
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
    grad.addColorStop(0, 'rgba(162, 124, 232, 0.52)');
    grad.addColorStop(0.65, 'rgba(176, 144, 238, 0.32)');
    grad.addColorStop(1, 'rgba(176, 144, 238, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 240; i += 1) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * 112;
      const px = 128 + Math.cos(ang) * dist;
      const py = 128 + Math.sin(ang) * dist;
      const radius = 2 + rng() * 3.8;
      ctx.fillStyle =
        rng() > 0.45 ? 'rgba(146, 102, 224, 0.72)' : 'rgba(202, 178, 248, 0.78)';
      ctx.beginPath();
      ctx.ellipse(px, py, radius, radius * 0.65, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Deterministic height function for Lane Cove / Northern Suburbs bushland horizon rings.
 */
function sampleHillHeight(
  angle: number,
  t: number,
  basePeak: number,
  phaseShift: number
): number {
  const ridgeProfile = Math.sin(t * Math.PI);
  const undulation =
    0.58 +
    0.22 * Math.sin(angle * 5 + phaseShift) +
    0.13 * Math.cos(angle * 9 - phaseShift * 1.4) +
    0.09 * Math.sin(angle * 15 + phaseShift * 0.6);
  return Math.max(0, ridgeProfile * basePeak * undulation);
}

/**
 * 1. Layered Rolling Sydney Hills & Horizon Perimeter + 310 Instanced Gum Canopies
 */
function buildRollingSydneyHills(root: THREE.Group, rng: () => number): void {
  const buildHillRing = (
    innerR: number,
    outerR: number,
    basePeak: number,
    phaseShift: number,
    lowColorHex: number,
    highColorHex: number,
    radialSegs: number,
    ringSegs: number
  ): THREE.Mesh => {
    const geom = new THREE.BufferGeometry();
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const lowColor = new THREE.Color(lowColorHex);
    const highColor = new THREE.Color(highColorHex);
    const tmpColor = new THREE.Color();

    for (let rIdx = 0; rIdx <= ringSegs; rIdx += 1) {
      const t = rIdx / ringSegs;
      const radius = THREE.MathUtils.lerp(innerR, outerR, t);
      for (let aIdx = 0; aIdx <= radialSegs; aIdx += 1) {
        const angle = (aIdx / radialSegs) * Math.PI * 2;
        const x = WORLD_CENTER_X + Math.cos(angle) * radius;
        const z = WORLD_CENTER_Z + Math.sin(angle) * radius;
        const h = sampleHillHeight(angle, t, basePeak, phaseShift) - 0.6;
        positions.push(x, h, z);

        const colorMix = THREE.MathUtils.clamp((h + 0.6) / (basePeak * 0.85), 0, 1);
        tmpColor.copy(lowColor).lerp(highColor, colorMix);
        colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
    }

    const stride = radialSegs + 1;
    for (let rIdx = 0; rIdx < ringSegs; rIdx += 1) {
      for (let aIdx = 0; aIdx < radialSegs; aIdx += 1) {
        const a = rIdx * stride + aIdx;
        const b = a + 1;
        const c = (rIdx + 1) * stride + aIdx;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    return mesh;
  };

  // Front emerald-eucalyptus Lane Cove bushland hills
  const frontHills = buildHillRing(158, 198, 22, 0.4, 0x52824b, 0x3b6845, 132, 10);
  root.add(frontHills);

  // Deeper blue-green atmospheric distant ridges
  const distantHills = buildHillRing(190, 238, 39, 1.9, 0x4b7470, 0x678d96, 132, 10);
  root.add(distantHills);

  // 310 Instanced distant gum tree canopies crowning the front hill ridge
  const treeCount = 310;
  const canopyGeom = new THREE.IcosahedronGeometry(3.2, 1);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
  });
  const canopyMesh = new THREE.InstancedMesh(canopyGeom, canopyMat, treeCount);
  canopyMesh.castShadow = false;
  canopyMesh.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const palette = [0x3d6b47, 0x4b7a4f, 0x355e43, 0x568654, 0x436e50];
  const color = new THREE.Color();

  for (let i = 0; i < treeCount; i += 1) {
    const angle = (i / treeCount) * Math.PI * 2 + (rng() - 0.5) * 0.04;
    const t = 0.22 + rng() * 0.62;
    const radius = THREE.MathUtils.lerp(158, 198, t);
    const x = WORLD_CENTER_X + Math.cos(angle) * radius;
    const z = WORLD_CENTER_Z + Math.sin(angle) * radius;
    const y = sampleHillHeight(angle, t, 22, 0.4) - 0.3;

    const sx = 0.85 + rng() * 0.95;
    const sy = 0.72 + rng() * 0.75;
    const sz = 0.85 + rng() * 0.95;

    dummy.position.set(x, y + sy * 1.4, z);
    dummy.rotation.set((rng() - 0.5) * 0.2, rng() * Math.PI * 2, (rng() - 0.5) * 0.2);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    canopyMesh.setMatrixAt(i, dummy.matrix);

    color.setHex(palette[Math.floor(rng() * palette.length)]);
    canopyMesh.setColorAt(i, color);
  }

  canopyMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
  root.add(canopyMesh);
}

/**
 * 2. Epping Town Centre & Station Modern Skyline (West / South-West behind Epping Station)
 */
function buildEppingTownCentreSkyline(root: THREE.Group): void {
  const skylineGroup = new THREE.Group();
  const warmFacadeTex = createTowerFacadeTexture(0.8);
  const coolFacadeTex = createTowerFacadeTexture(0.2);

  const podiumMat = new THREE.MeshStandardMaterial({ color: 0xcabca4, roughness: 0.82 });
  const lobbyGlassMat = new THREE.MeshStandardMaterial({
    color: 0x3b586e,
    roughness: 0.25,
    metalness: 0.3,
  });
  const balconyMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d1, roughness: 0.75 });
  const roofGreenMat = new THREE.MeshStandardMaterial({ color: 0x4f8a4b, roughness: 0.9 });
  const mechMat = new THREE.MeshStandardMaterial({ color: 0x8d979f, roughness: 0.7 });
  const parapetMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.78 });

  const towers: TowerSpec[] = [
    { x: -50, z: 54, width: 13, depth: 11, height: 34, rotY: 0.04, tone: 0.85, hasBalconies: true },
    { x: -67, z: 62, width: 14, depth: 12, height: 28, rotY: -0.05, tone: 0.25, hasBalconies: true },
    { x: -49, z: 34, width: 12, depth: 13, height: 42, rotY: 0.02, tone: 0.2, hasBalconies: true },
    { x: -66, z: 38, width: 15, depth: 12, height: 36, rotY: 0.0, tone: 0.8, hasBalconies: false },
    { x: -50, z: 14, width: 13, depth: 11, height: 45, rotY: -0.03, tone: 0.85, hasBalconies: true },
    { x: -68, z: 16, width: 13, depth: 13, height: 32, rotY: 0.06, tone: 0.3, hasBalconies: true },
    { x: -49, z: -6, width: 12, depth: 12, height: 38, rotY: 0.0, tone: 0.25, hasBalconies: true },
    { x: -67, z: -6, width: 14, depth: 11, height: 29, rotY: -0.04, tone: 0.8, hasBalconies: false },
    { x: -52, z: -26, width: 13, depth: 10, height: 26, rotY: 0.05, tone: 0.75, hasBalconies: true },
    { x: -69, z: -27, width: 12, depth: 11, height: 21, rotY: -0.02, tone: 0.2, hasBalconies: true },
    { x: -57, z: 71, width: 13, depth: 9, height: 22, rotY: 0.03, tone: 0.8, hasBalconies: true },
  ];

  for (let i = 0; i < towers.length; i += 1) {
    const spec = towers[i];
    const tower = new THREE.Group();
    tower.position.set(spec.x, 0, spec.z);
    tower.rotation.y = spec.rotY;

    const podiumH = 4.2;
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width + 1.4, podiumH, spec.depth + 1.4),
      podiumMat
    );
    podium.position.y = podiumH * 0.5;
    podium.castShadow = true;
    podium.receiveShadow = true;
    tower.add(podium);

    const retailBand = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width + 1.55, 2.2, spec.depth + 1.55),
      lobbyGlassMat
    );
    retailBand.position.y = 1.6;
    tower.add(retailBand);

    const shaftH = spec.height - podiumH;
    const shaftTex = (spec.tone > 0.5 ? warmFacadeTex : coolFacadeTex).clone();
    shaftTex.needsUpdate = true;
    shaftTex.repeat.set(
      Math.max(1, Math.round(spec.width / 8)),
      Math.max(1, Math.round(shaftH / 16))
    );

    const shaftMat = new THREE.MeshStandardMaterial({
      map: shaftTex,
      roughness: 0.35,
      metalness: 0.18,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(spec.width, shaftH, spec.depth), shaftMat);
    shaft.position.y = podiumH + shaftH * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tower.add(shaft);

    if (spec.hasBalconies) {
      const levels = Math.floor(shaftH / 4.8);
      for (let lv = 1; lv < levels; lv += 1) {
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(spec.width + 0.9, 0.34, spec.depth + 0.9),
          balconyMat
        );
        slab.position.y = podiumH + lv * 4.8;
        tower.add(slab);
      }
    }

    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width + 0.5, 1.1, spec.depth + 0.5),
      parapetMat
    );
    crown.position.y = spec.height + 0.45;
    tower.add(crown);

    const roofGarden = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.72, 0.85, spec.depth * 0.72),
      roofGreenMat
    );
    roofGarden.position.y = spec.height + 0.9;
    tower.add(roofGarden);

    const penthouse = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.42, 2.4, spec.depth * 0.38),
      mechMat
    );
    penthouse.position.set(spec.width * 0.12, spec.height + 1.9, -spec.depth * 0.12);
    tower.add(penthouse);

    const towerKeys = ['tower-a', 'tower-c', 'tower-e'] as const;
    tower.userData.glbSwap = {
      key: towerKeys[i % towerKeys.length],
      opts: { targetHeight: spec.height }
    };
    skylineGroup.add(tower);
  }

  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(36, 0.16, 114),
    new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.92 })
  );
  plaza.position.set(-58.5, 0.08, 19);
  plaza.receiveShadow = true;
  skylineGroup.add(plaza);

  root.add(skylineGroup);
}

/**
 * 3. Dense Lived-In Epping Suburbia (26 varied Sydney suburban houses + Hills Hoists!)
 */
function buildSuburbanHouses(
  root: THREE.Group,
  occupiedRects: Rect2D[]
): { hillsHoistHeads: THREE.Group[] } {
  const houseGroup = new THREE.Group();
  const hillsHoistHeads: THREE.Group[] = [];

  const brickTex = createHeritageBrickTexture();
  const weatherTex = createWeatherboardTexture();

  const wallMats = [
    new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.86 }), // Federation red brick
    new THREE.MeshStandardMaterial({ map: weatherTex, roughness: 0.82 }), // Cream weatherboard
    new THREE.MeshStandardMaterial({ color: 0xdfd0b4, roughness: 0.84 }), // Sydney sandstone
  ];
  const roofMats = [
    new THREE.MeshStandardMaterial({ color: 0xb55437, roughness: 0.76 }), // Terracotta hip
    new THREE.MeshStandardMaterial({ color: 0x4c5862, roughness: 0.65, metalness: 0.2 }), // Slate Colorbond
    new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.68, metalness: 0.18 }), // Charcoal roof
  ];

  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x6c96b2,
    roughness: 0.25,
    metalness: 0.25,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6f432b, roughness: 0.75 });
  const chimneyMat = new THREE.MeshStandardMaterial({ color: 0x9c4837, roughness: 0.88 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xa6835b, roughness: 0.92 });
  const shedMat = new THREE.MeshStandardMaterial({
    color: 0x5c7265,
    roughness: 0.72,
    metalness: 0.15,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x1a3254,
    roughness: 0.22,
    metalness: 0.55,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xbcc4ca,
    roughness: 0.4,
    metalness: 0.65,
  });

  const laundryColors = [0xe85d5d, 0xf6c94c, 0x52a8d8, 0xffffff, 0x73c476];
  const laundryMats = laundryColors.map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, side: THREE.DoubleSide })
  );

  const specs: HouseSpec[] = [
    // South-East behind Home (x: 28..96, z: 92..118)
    { x: 35, z: 98, rotY: Math.PI, style: 0, width: 10.5, depth: 8.5, hasSolar: true, hasShed: true, hasHillsHoist: true },
    { x: 51, z: 98, rotY: Math.PI, style: 1, width: 9.8, depth: 8.2, hasSolar: false, hasShed: false, hasHillsHoist: true },
    { x: 67, z: 98, rotY: Math.PI, style: 2, width: 11.0, depth: 8.5, hasSolar: true, hasShed: true, hasHillsHoist: false },
    { x: 84, z: 99, rotY: Math.PI, style: 0, width: 10.2, depth: 8.4, hasSolar: true, hasShed: false, hasHillsHoist: true },
    { x: 43, z: 114, rotY: 0, style: 2, width: 10.6, depth: 8.2, hasSolar: true, hasShed: true, hasHillsHoist: true },
    { x: 64, z: 114, rotY: 0, style: 1, width: 10.0, depth: 8.0, hasSolar: false, hasShed: false, hasHillsHoist: true },
    { x: 85, z: 114, rotY: 0, style: 0, width: 10.4, depth: 8.2, hasSolar: true, hasShed: true, hasHillsHoist: false },

    // East of Epping Oval / Norfolk Rd (x: 74..108, z: -155..35, clear of oval x:60..92, z:-86..-32)
    { x: 78, z: -146, rotY: -Math.PI / 2, style: 0, width: 10.5, depth: 8.2, hasSolar: true, hasShed: true, hasHillsHoist: true },
    { x: 98, z: -142, rotY: -Math.PI / 2, style: 1, width: 9.8, depth: 8.2, hasSolar: false, hasShed: false, hasHillsHoist: true },
    { x: 78, z: -124, rotY: -Math.PI / 2, style: 2, width: 10.8, depth: 8.4, hasSolar: true, hasShed: true, hasHillsHoist: false },
    { x: 98, z: -120, rotY: -Math.PI / 2, style: 0, width: 10.2, depth: 8.0, hasSolar: true, hasShed: false, hasHillsHoist: true },
    { x: 80, z: -101, rotY: -Math.PI / 2, style: 1, width: 10.0, depth: 8.2, hasSolar: true, hasShed: true, hasHillsHoist: true },
    { x: 103, z: -72, rotY: -Math.PI / 2, style: 2, width: 10.4, depth: 8.2, hasSolar: true, hasShed: false, hasHillsHoist: true },
    { x: 103, z: -48, rotY: -Math.PI / 2, style: 0, width: 10.0, depth: 8.2, hasSolar: false, hasShed: true, hasHillsHoist: true },
    { x: 79, z: -16, rotY: -Math.PI / 2, style: 1, width: 10.4, depth: 8.4, hasSolar: true, hasShed: false, hasHillsHoist: true },
    { x: 98, z: -12, rotY: -Math.PI / 2, style: 2, width: 10.0, depth: 8.0, hasSolar: true, hasShed: true, hasHillsHoist: false },
    { x: 79, z: 8, rotY: -Math.PI / 2, style: 0, width: 10.5, depth: 8.2, hasSolar: false, hasShed: true, hasHillsHoist: true },
    { x: 98, z: 12, rotY: -Math.PI / 2, style: 1, width: 9.8, depth: 8.0, hasSolar: true, hasShed: false, hasHillsHoist: true },
    { x: 84, z: 29, rotY: 0, style: 2, width: 10.8, depth: 8.2, hasSolar: true, hasShed: true, hasHillsHoist: true },

    // North of Epping Public School (x: -10..68, z: -175..-162)
    { x: -4, z: -169, rotY: 0, style: 1, width: 9.6, depth: 7.8, hasSolar: true, hasShed: false, hasHillsHoist: true },
    { x: 14, z: -169, rotY: 0, style: 0, width: 10.4, depth: 8.0, hasSolar: true, hasShed: true, hasHillsHoist: false },
    { x: 32, z: -169, rotY: 0, style: 2, width: 10.2, depth: 8.0, hasSolar: false, hasShed: false, hasHillsHoist: true },
    { x: 50, z: -169, rotY: 0, style: 0, width: 10.6, depth: 8.2, hasSolar: true, hasShed: true, hasHillsHoist: true },
    { x: 66, z: -168, rotY: 0, style: 1, width: 9.8, depth: 7.8, hasSolar: true, hasShed: false, hasHillsHoist: true },

    // Mid-block residential pockets (strictly clear of Pembroke St, Oxford St & Norfolk Rd)
    { x: 24, z: 1, rotY: -Math.PI / 2, style: 0, width: 10.0, depth: 8.0, hasSolar: true, hasShed: true, hasHillsHoist: true },
    { x: 24, z: 29, rotY: 0, style: 1, width: 9.8, depth: 7.4, hasSolar: true, hasShed: false, hasHillsHoist: true },
  ];

  const wallH = 3.5;

  for (let i = 0; i < specs.length; i += 1) {
    const s = specs[i];
    const house = new THREE.Group();
    house.position.set(s.x, 0, s.z);
    house.rotation.y = s.rotY;

    const halfSpan = Math.max(s.width, s.depth) * 0.5 + 3.2;
    occupiedRects.push({
      minX: s.x - halfSpan,
      maxX: s.x + halfSpan,
      minZ: s.z - halfSpan,
      maxZ: s.z + halfSpan,
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(s.width, wallH, s.depth),
      wallMats[s.style]
    );
    body.position.y = wallH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    const roofH = 2.45;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1, roofH, 4), roofMats[s.style]);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set((s.width + 1.15) / Math.SQRT2, 1, (s.depth + 1.15) / Math.SQRT2);
    roof.position.y = wallH + roofH * 0.5;
    roof.castShadow = true;
    roof.receiveShadow = true;
    house.add(roof);

    const porchRoof = new THREE.Mesh(
      new THREE.BoxGeometry(s.width * 0.52, 0.22, 1.9),
      roofMats[s.style]
    );
    porchRoof.position.set(0, 2.75, s.depth * 0.5 + 0.9);
    house.add(porchRoof);

    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(s.width * 0.52, 0.28, 1.85),
      trimMat
    );
    porchDeck.position.set(0, 0.14, s.depth * 0.5 + 0.85);
    house.add(porchDeck);

    for (const px of [-s.width * 0.23, s.width * 0.23]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.55, 0.14), trimMat);
      post.position.set(px, 1.42, s.depth * 0.5 + 1.65);
      house.add(post);
    }

    const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.15, 0.12), doorMat);
    door.position.set(0, 1.18, s.depth * 0.5 + 0.04);
    house.add(door);

    const winPositions: Array<[number, number, number]> = [
      [-s.width * 0.31, s.depth * 0.5 + 0.05, 0],
      [s.width * 0.31, s.depth * 0.5 + 0.05, 0],
      [-s.width * 0.3, -s.depth * 0.5 - 0.05, Math.PI],
      [s.width * 0.3, -s.depth * 0.5 - 0.05, Math.PI],
    ];
    for (let w = 0; w < winPositions.length; w += 1) {
      const [wx, wz, wyRot] = winPositions[w];
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.28, 0.1), trimMat);
      frame.position.set(wx, 1.95, wz);
      frame.rotation.y = wyRot;
      house.add(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.05, 0.13), glassMat);
      pane.position.set(wx, 1.95, wz);
      pane.rotation.y = wyRot;
      house.add(pane);
    }

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.2, 0.85), chimneyMat);
    chimney.position.set(s.width * 0.26, wallH + 1.35, -s.depth * 0.18);
    house.add(chimney);

    if (s.hasSolar) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 1.7), solarMat);
      panel.position.set(-s.width * 0.14, wallH + 1.32, s.depth * 0.22);
      panel.rotation.x = 0.48;
      house.add(panel);
    }

    const yardDepth = 5.4;
    const fenceW = s.width + 2.2;
    const backFence = new THREE.Mesh(new THREE.BoxGeometry(fenceW, 1.55, 0.14), fenceMat);
    backFence.position.set(0, 0.78, -s.depth * 0.5 - yardDepth);
    house.add(backFence);

    for (const side of [-1, 1]) {
      const sideFence = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.55, yardDepth), fenceMat);
      sideFence.position.set(side * fenceW * 0.5, 0.78, -s.depth * 0.5 - yardDepth * 0.5);
      house.add(sideFence);
    }

    if (s.hasShed) {
      const shed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.0, 1.8), shedMat);
      shed.position.set(s.width * 0.34, 1.0, -s.depth * 0.5 - yardDepth + 1.25);
      shed.castShadow = true;
      house.add(shed);
    }

    if (s.hasHillsHoist) {
      const hoistBase = new THREE.Group();
      hoistBase.position.set(-s.width * 0.18, 0, -s.depth * 0.5 - 2.8);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.15, 6), steelMat);
      pole.position.y = 1.08;
      hoistBase.add(pole);

      const head = new THREE.Group();
      head.position.y = 2.05;
      for (let armIdx = 0; armIdx < 4; armIdx += 1) {
        const armGroup = new THREE.Group();
        armGroup.rotation.y = (armIdx * Math.PI) / 2;

        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45, 5), steelMat);
        arm.rotation.z = -1.25;
        arm.position.set(0.66, 0.22, 0);
        armGroup.add(arm);

        if (armIdx % 2 === 0) {
          const cloth = new THREE.Mesh(
            new THREE.PlaneGeometry(0.45, 0.55),
            laundryMats[(i + armIdx) % laundryMats.length]
          );
          cloth.position.set(0.75, 0.02, 0.22);
          armGroup.add(cloth);
        }
        head.add(armGroup);
      }

      const wireRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.014, 4, 16), steelMat);
      wireRing.rotation.x = Math.PI / 2;
      wireRing.position.y = 0.28;
      head.add(wireRing);

      hoistBase.userData.keepWithGlb = true;
      hoistBase.add(head);
      house.add(hoistBase);
      hillsHoistHeads.push(head);
    }

    const houseKeys = ['house-a', 'house-b', 'house-c', 'house-d', 'house-f', 'house-h', 'house-m', 'house-q'] as const;
    house.userData.glbSwap = {
      key: houseKeys[i % houseKeys.length],
      opts: { targetHeight: 7.2 }
    };
    houseGroup.add(house);
  }

  root.add(houseGroup);
  return { hillsHoistHeads };
}

/**
 * Helper to compute the winding Devlins Creek centerline X coordinate for z in [-86, -42].
 */
function devlinsCreekCenterX(z: number): number {
  const t = (z + 86) / 44;
  return 27.0 + Math.sin(t * Math.PI * 2.15) * 2.6 + Math.cos(t * Math.PI * 1.1) * 0.9;
}

/**
 * 4. Shimmering Devlins Creek Bushland Stream (x: 18..36, z: -86..-42)
 */
function buildDevlinsCreek(
  root: THREE.Group,
  rng: () => number
): {
  waterTex: THREE.CanvasTexture;
  shimmerMat: THREE.MeshStandardMaterial;
  swayingReeds: THREE.Group[];
} {
  const creekGroup = new THREE.Group();
  const segments = 40;
  const zStart = -86;
  const zEnd = -42;

  const buildRibbon = (halfWidth: number, yPos: number): THREE.BufferGeometry => {
    const geom = new THREE.BufferGeometry();
    const pos: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i += 1) {
      const v = i / segments;
      const z = THREE.MathUtils.lerp(zStart, zEnd, v);
      const cx = devlinsCreekCenterX(z);
      const widthMod = 0.88 + 0.24 * Math.sin(v * Math.PI * 3.5);
      const hw = halfWidth * widthMod;

      pos.push(cx - hw, yPos, z);
      pos.push(cx + hw, yPos, z);
      uvs.push(0, v);
      uvs.push(1, v);

      if (i < segments) {
        const base = i * 2;
        indices.push(base, base + 2, base + 1);
        indices.push(base + 1, base + 2, base + 3);
      }
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  };

  // Warm sandstone creek bed
  const bedMesh = new THREE.Mesh(
    buildRibbon(3.4, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x9b8668, roughness: 0.95 })
  );
  bedMesh.receiveShadow = true;
  creekGroup.add(bedMesh);

  // Shimmering animated water surface
  const waterTex = createWaterShimmerTexture();
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0x7fd4e6,
    roughness: 0.16,
    metalness: 0.22,
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(buildRibbon(2.55, 0.13), waterMat);
  waterMesh.receiveShadow = true;
  creekGroup.add(waterMesh);

  // Secondary sunlit specular sparkle ribbon
  const shimmerMat = new THREE.MeshStandardMaterial({
    color: 0xdff9ff,
    emissive: 0x4ca9c2,
    emissiveIntensity: 0.25,
    roughness: 0.1,
    transparent: true,
    opacity: 0.28,
  });
  const shimmerMesh = new THREE.Mesh(buildRibbon(1.2, 0.155), shimmerMat);
  creekGroup.add(shimmerMesh);

  // Sydney sandstone boulders & mossy rocks along both banks (InstancedMesh)
  const rockCount = 68;
  const rockGeom = new THREE.DodecahedronGeometry(0.65, 1);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
  });
  const rocks = new THREE.InstancedMesh(rockGeom, rockMat, rockCount);
  rocks.castShadow = true;
  rocks.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const rockColors = [0xd4bb95, 0xc3a880, 0xb29978, 0x7d8f66, 0xcab48e];
  const color = new THREE.Color();

  for (let i = 0; i < rockCount; i += 1) {
    let z = THREE.MathUtils.lerp(zStart + 1, zEnd - 1, rng());
    if (Math.abs(z + 64) < 2.1) {
      z = z < -64 ? -66.4 : -61.6;
    }
    const side = i % 2 === 0 ? -1 : 1;
    const cx = devlinsCreekCenterX(z);
    const offset = 2.4 + rng() * 2.1;
    const rx = THREE.MathUtils.clamp(cx + side * offset, 19.2, 34.8);
    const sx = 0.65 + rng() * 1.15;
    const sy = 0.4 + rng() * 0.72;
    const sz = 0.65 + rng() * 1.15;

    dummy.position.set(rx, sy * 0.32, z);
    dummy.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);

    color.setHex(rockColors[Math.floor(rng() * rockColors.length)]);
    rocks.setColorAt(i, color);
  }
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  creekGroup.add(rocks);

  // Tall creek reeds (InstancedMesh with every slot cleanly positioned along banks)
  const reedCount = 110;
  const reedGeom = new THREE.CylinderGeometry(0.02, 0.055, 1.35, 5);
  reedGeom.translate(0, 0.675, 0);
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x5c8c42, roughness: 0.85 });
  const reeds = new THREE.InstancedMesh(reedGeom, reedMat, reedCount);

  for (let i = 0; i < reedCount; i += 1) {
    let z = THREE.MathUtils.lerp(zStart + 1.5, zEnd - 1.5, rng());
    if (Math.abs(z + 64) < 2.4) {
      z = z < -64 ? -66.8 : -61.2;
    }
    const side = i % 2 === 0 ? -1 : 1;
    const cx = devlinsCreekCenterX(z);
    const x = cx + side * (2.15 + rng() * 1.35);

    dummy.position.set(x, 0.05, z);
    dummy.rotation.set((rng() - 0.5) * 0.28, rng() * Math.PI * 2, (rng() - 0.5) * 0.28);
    const s = 0.7 + rng() * 0.65;
    dummy.scale.set(1, s, 1);
    dummy.updateMatrix();
    reeds.setMatrixAt(i, dummy.matrix);
  }
  reeds.instanceMatrix.needsUpdate = true;
  creekGroup.add(reeds);

  // Hero gently swaying cattail reed tufts pivoted cleanly at their own roots
  const swayingReeds: THREE.Group[] = [];
  const tuftCoords: Array<[number, number]> = [
    [24.0, -78],
    [31.2, -73],
    [23.2, -68],
    [31.6, -59],
    [23.8, -51],
    [30.5, -46],
  ];
  const cattailTopMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  for (let i = 0; i < tuftCoords.length; i += 1) {
    const [tx, tz] = tuftCoords[i];
    const tuft = new THREE.Group();
    tuft.position.set(tx, 0.04, tz);
    for (let b = 0; b < 4; b += 1) {
      const stalk = new THREE.Mesh(reedGeom, reedMat);
      stalk.position.set((b - 1.5) * 0.12, 0, (b % 2) * 0.12);
      stalk.rotation.z = (b - 1.5) * 0.08;
      stalk.scale.set(1, 0.9 + (b % 3) * 0.16, 1);
      tuft.add(stalk);

      if (b % 2 === 0) {
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 6), cattailTopMat);
        head.position.set((b - 1.5) * 0.16, 1.25, (b % 2) * 0.12);
        tuft.add(head);
      }
    }
    creekGroup.add(tuft);
    swayingReeds.push(tuft);
  }

  // Lush Australian tree-ferns along shaded creek banks
  const fernTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4d392b, roughness: 0.95 });
  const fernFrondMat = new THREE.MeshStandardMaterial({
    color: 0x3b8644,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const fernCoords: Array<[number, number, number]> = [
    [22.5, -80, 1.15],
    [32.2, -76, 1.0],
    [21.8, -70, 1.25],
    [32.6, -57, 1.1],
    [22.2, -52, 1.05],
    [31.5, -46, 1.2],
    [23.0, -44, 0.95],
  ];
  for (let i = 0; i < fernCoords.length; i += 1) {
    const [fx, fz, scale] = fernCoords[i];
    const fern = new THREE.Group();
    fern.position.set(fx, 0, fz);

    const trunkH = 1.65 * scale;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scale, 0.22 * scale, trunkH, 7),
      fernTrunkMat
    );
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    fern.add(trunk);

    const frondCount = 9;
    for (let f = 0; f < frondCount; f += 1) {
      const frondPivot = new THREE.Group();
      frondPivot.position.y = trunkH - 0.08;
      frondPivot.rotation.y = (f / frondCount) * Math.PI * 2 + i * 0.3;

      const frond = new THREE.Mesh(
        new THREE.ConeGeometry(0.42 * scale, 1.85 * scale, 4),
        fernFrondMat
      );
      frond.scale.set(1.0, 1.0, 0.16);
      frond.rotation.z = -1.25;
      frond.position.set(0.88 * scale, 0.22 * scale, 0);
      frondPivot.add(frond);
      fern.add(frondPivot);
    }
    creekGroup.add(fern);
  }

  // Cute timber bushland footbridge spanning Devlins Creek at z = -64
  const bridgeZ = -64;
  const bridgeCenterX = devlinsCreekCenterX(bridgeZ);
  const bridge = new THREE.Group();
  bridge.position.set(bridgeCenterX, 0, bridgeZ);

  const timberMat = new THREE.MeshStandardMaterial({ color: 0x9b6d46, roughness: 0.88 });
  const timberDarkMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2e, roughness: 0.9 });
  const abutmentMat = new THREE.MeshStandardMaterial({ color: 0xcbb48e, roughness: 0.9 });

  const span = 8.4;
  const planks = 18;
  for (let p = 0; p < planks; p += 1) {
    const t = p / (planks - 1);
    const px = THREE.MathUtils.lerp(-span * 0.5, span * 0.5, t);
    const archY = 0.38 + Math.sin(t * Math.PI) * 0.55;
    const slope = Math.cos(t * Math.PI) * 0.21;

    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 2.3), timberMat);
    plank.position.set(px, archY, 0);
    plank.rotation.z = slope;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
  }

  const postCount = 6;
  for (const side of [-1, 1]) {
    const railZ = side * 1.08;
    for (let k = 0; k < postCount; k += 1) {
      const t = k / (postCount - 1);
      const px = THREE.MathUtils.lerp(-span * 0.48, span * 0.48, t);
      const baseY = 0.35 + Math.sin(t * Math.PI) * 0.55;

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), timberDarkMat);
      post.position.set(px, baseY + 0.52, railZ);
      post.castShadow = true;
      bridge.add(post);

      if (k < postCount - 1) {
        const nextT = (k + 1) / (postCount - 1);
        const nextX = THREE.MathUtils.lerp(-span * 0.48, span * 0.48, nextT);
        const nextY = 0.35 + Math.sin(nextT * Math.PI) * 0.55;
        const dx = nextX - px;
        const dy = nextY - baseY;
        const segLen = Math.hypot(dx, dy);
        const segAngle = Math.atan2(dy, dx);

        for (const railOffset of [0.55, 0.98]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.08, 0.09, 0.09), timberMat);
          rail.position.set((px + nextX) * 0.5, (baseY + nextY) * 0.5 + railOffset, railZ);
          rail.rotation.z = segAngle;
          bridge.add(rail);
        }
      }
    }
  }

  for (const side of [-1, 1]) {
    const abut = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 2.7), abutmentMat);
    abut.position.set(side * (span * 0.5 + 0.35), 0.22, 0);
    abut.receiveShadow = true;
    bridge.add(abut);
  }

  creekGroup.add(bridge);
  root.add(creekGroup);

  return { waterTex, shimmerMat, swayingReeds };
}

/**
 * 5. Epping Oval Alive (x: 60..92, z: -86..-32)
 */
function buildEppingOval(root: THREE.Group): { swingPivots: THREE.Group[] } {
  const ovalGroup = new THREE.Group();
  const swingPivots: THREE.Group[] = [];

  const cx = 77;
  const cz = -59;

  // Crisp oval turf pad with painted boundary lines
  const turfTex = createOvalTurfTexture();
  const turfGeom = new THREE.CylinderGeometry(1, 1, 0.14, 48);
  const turfMat = new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.92 });
  const turf = new THREE.Mesh(turfGeom, turfMat);
  turf.position.set(cx, 0.07, cz);
  turf.scale.set(13.8, 1, 22.8);
  turf.receiveShadow = true;
  ovalGroup.add(turf);

  // Centre tan cricket pitch strip
  const pitch = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.04, 11.2),
    new THREE.MeshStandardMaterial({ color: 0xd6b888, roughness: 0.92 })
  );
  pitch.position.set(cx, 0.16, cz);
  pitch.receiveShadow = true;
  ovalGroup.add(pitch);

  // Popping creases & wooden cricket stumps at both ends
  const creaseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const stumpMat = new THREE.MeshStandardMaterial({ color: 0xe6c88a, roughness: 0.7 });
  for (const end of [-1, 1]) {
    const crease = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.02, 0.08), creaseMat);
    crease.position.set(cx, 0.185, cz + end * 4.4);
    ovalGroup.add(crease);

    for (const sx of [-0.14, 0, 0.14]) {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.72, 6), stumpMat);
      stump.position.set(cx + sx, 0.54, cz + end * 4.75);
      ovalGroup.add(stump);
    }
    const bail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.03), stumpMat);
    bail.position.set(cx, 0.91, cz + end * 4.75);
    ovalGroup.add(bail);
  }

  // White Australian rugby / soccer H-frame goalposts at north & south ends
  const goalMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fb, roughness: 0.45 });
  for (const end of [-1, 1]) {
    const gz = cz + end * 19.6;
    for (const side of [-1, 1]) {
      const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 6.2, 8), goalMat);
      upright.position.set(cx + side * 2.4, 3.1, gz);
      upright.castShadow = true;
      ovalGroup.add(upright);
    }
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 4.9, 8), goalMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(cx, 2.75, gz);
    ovalGroup.add(crossbar);
  }

  // Charming heritage green-and-cream Epping Oval Pavilion (x: 60.5..64.5, z: -65..-53)
  const pav = new THREE.Group();
  pav.position.set(62.2, 0, -59);

  const pavWallMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.82 });
  const pavGreenMat = new THREE.MeshStandardMaterial({ color: 0x2c6345, roughness: 0.75 });
  const pavDeckMat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.88 });
  const pavWinMat = new THREE.MeshStandardMaterial({ color: 0x5c859e, roughness: 0.3 });

  const pavDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 11.4), pavDeckMat);
  pavDeck.position.set(0.35, 0.175, 0);
  pavDeck.receiveShadow = true;
  pav.add(pavDeck);

  const pavBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.2, 10.6), pavWallMat);
  pavBody.position.set(-0.2, 1.95, 0);
  pavBody.castShadow = true;
  pavBody.receiveShadow = true;
  pav.add(pavBody);

  const pavDado = new THREE.Mesh(new THREE.BoxGeometry(3.28, 1.05, 10.68), pavGreenMat);
  pavDado.position.set(-0.2, 0.88, 0);
  pav.add(pavDado);

  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(1, 1.9, 4), pavGreenMat);
  pavRoof.rotation.y = Math.PI / 4;
  pavRoof.scale.set(5.4 / Math.SQRT2, 1, 12.2 / Math.SQRT2);
  pavRoof.position.set(0.3, 4.45, 0);
  pavRoof.castShadow = true;
  pav.add(pavRoof);

  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  for (const pz of [-5.0, -2.5, 0, 2.5, 5.0]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.14), postMat);
    post.position.set(2.35, 1.95, pz);
    pav.add(post);
  }

  for (const wz of [-3.2, 0, 3.2]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 1.8), pavWinMat);
    win.position.set(1.42, 2.25, wz);
    pav.add(win);
  }

  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 4.6), pavGreenMat);
  signBoard.position.set(2.42, 3.55, 0);
  pav.add(signBoard);

  ovalGroup.add(pav);

  // Spectator benches along oval perimeter
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0xa47449, roughness: 0.86 });
  const benchLegMat = new THREE.MeshStandardMaterial({ color: 0x3b4349, roughness: 0.7 });
  const benchCoords: Array<[number, number, number]> = [
    [62.5, -72, Math.PI / 2],
    [62.5, -46, Math.PI / 2],
    [91.4, -67, -Math.PI / 2],
    [91.4, -51, -Math.PI / 2],
  ];
  for (let i = 0; i < benchCoords.length; i += 1) {
    const [bx, bz, rot] = benchCoords[i];
    const bench = new THREE.Group();
    bench.position.set(bx, 0, bz);
    bench.rotation.y = rot;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.58), benchWoodMat);
    seat.position.y = 0.52;
    seat.castShadow = true;
    bench.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 0.08), benchWoodMat);
    back.position.set(0, 0.82, -0.26);
    back.rotation.x = -0.15;
    bench.add(back);

    for (const lx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.52), benchLegMat);
      leg.position.set(lx, 0.26, 0);
      bench.add(leg);
    }
    ovalGroup.add(bench);
  }

  // Bright kids' playground at sunny south-west corner of oval reserve (x: 61..73, z: -36..-31)
  const play = new THREE.Group();
  play.position.set(66.5, 0, -33.5);

  const barkPad = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.14, 5.4),
    new THREE.MeshStandardMaterial({ color: 0xc2935b, roughness: 0.96 })
  );
  barkPad.position.y = 0.07;
  barkPad.receiveShadow = true;
  play.add(barkPad);

  const borderMat = new THREE.MeshStandardMaterial({ color: 0x7b5636, roughness: 0.9 });
  const borderN = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.26, 0.18), borderMat);
  borderN.position.set(0, 0.13, -2.7);
  play.add(borderN);
  const borderS = borderN.clone();
  borderS.position.z = 2.7;
  play.add(borderS);

  const redMat = new THREE.MeshStandardMaterial({ color: 0xe34a3c, roughness: 0.55 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf7c948, roughness: 0.5 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2d7dd2, roughness: 0.5 });

  const fort = new THREE.Group();
  fort.position.set(-2.9, 0.14, 0);
  for (const px of [-0.8, 0.8]) {
    for (const pz of [-0.8, 0.8]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.7, 7), blueMat);
      pole.position.set(px, 1.35, pz);
      pole.castShadow = true;
      fort.add(pole);
    }
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 1.75), redMat);
  deck.position.y = 1.55;
  fort.add(deck);

  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.95, 4), yellowMat);
  canopy.rotation.y = Math.PI / 4;
  canopy.position.y = 3.1;
  canopy.castShadow = true;
  fort.add(canopy);

  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 2.65), yellowMat);
  chute.position.set(0, 0.88, 1.9);
  chute.rotation.x = 0.58;
  chute.castShadow = true;
  fort.add(chute);
  play.add(fort);

  const swings = new THREE.Group();
  swings.position.set(2.4, 0.14, 0);

  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.8, 8), redMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.y = 2.65;
  swings.add(topBar);

  for (const sx of [-1.8, 1.8]) {
    for (const dir of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 7), blueMat);
      leg.position.set(sx, 1.35, dir * 0.55);
      leg.rotation.x = dir * 0.36;
      leg.castShadow = true;
      swings.add(leg);
    }
  }

  const chainMat = new THREE.MeshStandardMaterial({
    color: 0x8e969d,
    metalness: 0.6,
    roughness: 0.4,
  });
  for (const seatX of [-0.72, 0.72]) {
    const pivot = new THREE.Group();
    pivot.position.set(seatX, 2.65, 0);

    for (const cxOff of [-0.22, 0.22]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.85, 5), chainMat);
      chain.position.set(cxOff, -0.92, 0);
      pivot.add(chain);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.28), yellowMat);
    seat.position.y = -1.86;
    pivot.add(seat);

    swings.add(pivot);
    swingPivots.push(pivot);
  }
  play.add(swings);

  ovalGroup.add(play);
  root.add(ovalGroup);
  return { swingPivots };
}

/**
 * 6. Epping Public School Campus Enrichment (west campus x: -14..7, z: -156..-123,
 * strictly clear of existing gate/building x: 8..39, z: -158..-122 and rail x: -33..-18!)
 */
function buildSchoolCampusEnrichment(root: THREE.Group): { buntingFlags: THREE.Mesh[] } {
  const schoolGroup = new THREE.Group();
  const buntingFlags: THREE.Mesh[] = [];

  const brickTex = createHeritageBrickTexture();
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85 });
  const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xe0cda9, roughness: 0.85 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: 0xb65236, roughness: 0.76 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.7 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x6794b0,
    roughness: 0.25,
    metalness: 0.22,
  });

  // A. Second Heritage Red-Brick Classroom Wing at (-7, -151)
  const wing = new THREE.Group();
  wing.position.set(-7, 0, -151);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.55, 7.7), sandstoneMat);
  plinth.position.y = 0.275;
  wing.add(plinth);

  const wingBody = new THREE.Mesh(new THREE.BoxGeometry(11.8, 4.1, 7.3), brickMat);
  wingBody.position.y = 2.6;
  wingBody.castShadow = true;
  wingBody.receiveShadow = true;
  wing.add(wingBody);

  const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(1, 2.6, 4), terracottaMat);
  wingRoof.rotation.y = Math.PI / 4;
  wingRoof.scale.set(13.0 / Math.SQRT2, 1, 8.6 / Math.SQRT2);
  wingRoof.position.y = 5.9;
  wingRoof.castShadow = true;
  wing.add(wingRoof);

  const cupola = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.1), trimMat);
  cupola.position.y = 7.25;
  wing.add(cupola);
  const cupolaCap = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.75, 4), terracottaMat);
  cupolaCap.rotation.y = Math.PI / 4;
  cupolaCap.position.y = 8.1;
  wing.add(cupolaCap);

  for (const wx of [-4.0, -1.35, 1.35, 4.0]) {
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.05, 0.12), trimMat);
      frame.position.set(wx, 2.65, side * 3.66);
      wing.add(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.82, 0.15), windowMat);
      pane.position.set(wx, 2.65, side * 3.66);
      wing.add(pane);

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 0.2), sandstoneMat);
      lintel.position.set(wx, 3.76, side * 3.68);
      wing.add(lintel);
    }
  }
  schoolGroup.add(wing);

  // B. Authentic NSW COLA (Covered Outdoor Learning Area) at (-7, -139)
  const cola = new THREE.Group();
  cola.position.set(-7, 0, -139);

  const slabMat = new THREE.MeshStandardMaterial({ color: 0xd5d2cb, roughness: 0.92 });
  const colaBlueMat = new THREE.MeshStandardMaterial({
    color: 0x2463a8,
    roughness: 0.55,
    metalness: 0.25,
  });
  const colaPoleMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.5,
    metalness: 0.4,
  });

  const slab = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.16, 7.6), slabMat);
  slab.position.y = 0.08;
  slab.receiveShadow = true;
  cola.add(slab);

  for (const px of [-5.1, 0, 5.1]) {
    for (const pz of [-3.3, 3.3]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.4, 8), colaPoleMat);
      col.position.set(px, 2.2, pz);
      col.castShadow = true;
      cola.add(col);
    }
  }

  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.18, 4.35), colaBlueMat);
    panel.position.set(0, 4.78, side * 2.02);
    panel.rotation.x = side * 0.2;
    panel.castShadow = true;
    panel.receiveShadow = true;
    cola.add(panel);
  }

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(12.25, 0.24, 0.28), trimMat);
  ridge.position.y = 5.2;
  cola.add(ridge);

  const lunchWoodMat = new THREE.MeshStandardMaterial({ color: 0xb6814e, roughness: 0.85 });
  for (const tx of [-2.8, 2.8]) {
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.9), lunchWoodMat);
    tableTop.position.set(tx, 0.78, 0);
    cola.add(tableTop);
    for (const bz of [-0.75, 0.75]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.34), lunchWoodMat);
      bench.position.set(tx, 0.45, bz);
      cola.add(bench);
    }
  }
  schoolGroup.add(cola);

  // C. Outdoor Basketball / Netball Court at (-5, -127.5)
  const court = new THREE.Group();
  court.position.set(-5, 0, -127.5);

  const courtTex = createCourtTexture();
  const courtPad = new THREE.Mesh(
    new THREE.BoxGeometry(14.6, 0.12, 8.8),
    new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.86 })
  );
  courtPad.position.y = 0.06;
  courtPad.receiveShadow = true;
  court.add(courtPad);

  const hoopPoleMat = new THREE.MeshStandardMaterial({
    color: 0x3b4854,
    metalness: 0.45,
    roughness: 0.45,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xeb5e28, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const hoop = new THREE.Group();
    hoop.position.set(side * 6.5, 0.12, 0);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.3, 8), hoopPoleMat);
    pole.position.y = 1.65;
    pole.castShadow = true;
    hoop.add(pole);

    const board = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 1.65), trimMat);
    board.position.set(-side * 0.25, 3.15, 0);
    hoop.add(board);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 6, 16), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(-side * 0.56, 2.86, 0);
    hoop.add(rim);

    court.add(hoop);
  }
  schoolGroup.add(court);

  // D. Colourful School Bunting Flags pivoted locally along their cord
  const flagPalette = [0xf7c948, 0x3ba0e6, 0xeb5e55, 0x57c27c, 0xa87de8];
  const flagMats = flagPalette.map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, side: THREE.DoubleSide })
  );
  const flagGeom = new THREE.ConeGeometry(0.24, 0.45, 3);
  flagGeom.rotateX(Math.PI);
  flagGeom.translate(0, -0.22, 0);

  const addBuntingLine = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    count: number
  ): void => {
    const dx = bx - ax;
    const dz = bz - az;
    const yaw = Math.atan2(dx, dz);

    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const sag = Math.sin(t * Math.PI) * 0.45;
      const flag = new THREE.Mesh(flagGeom, flagMats[i % flagMats.length]);
      flag.position.set(
        THREE.MathUtils.lerp(ax, bx, t),
        THREE.MathUtils.lerp(ay, by, t) - sag,
        THREE.MathUtils.lerp(az, bz, t)
      );
      flag.rotation.y = yaw + Math.PI / 2;
      schoolGroup.add(flag);
      buntingFlags.push(flag);
    }
  };

  addBuntingLine(-1.0, 4.45, -142.3, -1.0, 4.45, -135.7, 10);
  addBuntingLine(3.8, 3.65, -153, 3.8, 3.65, -142, 14);
  addBuntingLine(3.8, 3.65, -142, 3.8, 3.65, -131, 14);

  const buntingPoleMat = new THREE.MeshStandardMaterial({ color: 0xf0f2f5, roughness: 0.6 });
  for (const pz of [-153, -142, -131]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.7, 7), buntingPoleMat);
    p.position.set(3.8, 1.85, pz);
    schoolGroup.add(p);
  }

  // E. Native school timber-sleeper garden beds
  const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x7a5739, roughness: 0.92 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4f3b2b, roughness: 0.98 });
  const bedSpecs: Array<[number, number, number, number]> = [
    [4.8, -149.5, 1.8, 7.0],
    [4.8, -138.5, 1.8, 6.2],
    [-13.8, -144.5, 1.4, 14.0],
  ];
  for (let i = 0; i < bedSpecs.length; i += 1) {
    const [bx, bz, bw, bd] = bedSpecs[i];
    const box = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.36, bd), sleeperMat);
    box.position.set(bx, 0.18, bz);
    schoolGroup.add(box);

    const soil = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.24, 0.38, bd - 0.24), soilMat);
    soil.position.set(bx, 0.2, bz);
    schoolGroup.add(soil);
  }

  root.add(schoolGroup);
  return { buntingFlags };
}

/**
 * 7. Authentic Aussie Streetscape & Botanical Richness (InstancedMesh for 60 FPS!)
 */
function buildBotanicalAndStreetscape(
  root: THREE.Group,
  occupiedRects: Rect2D[],
  rng: () => number
): void {
  const streetGroup = new THREE.Group();
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // --- A. 74 Layered Multi-Sphere Organic Background Gum & Jacaranda Trees (InstancedMesh) ---
  interface TreePlacement {
    x: number;
    z: number;
    scale: number;
    isJacaranda: boolean;
  }

  const treePlacements: TreePlacement[] = [];

  // Curated Jacaranda trees along Pembroke St verges, Oxford St edge & oval surrounds
  const curatedJacarandas: Array<[number, number, number]> = [
    [14.8, 20.0, 1.1],
    [14.8, 12.0, 1.0],
    [14.8, -12.0, 1.15],
    [35.2, 16.0, 1.06],
    [15.2, 35.2, 1.05],
    [35.2, 35.0, 1.08],
    [34.5, 86.8, 1.12],
    [52.5, 86.8, 1.05],
    [70.5, 86.8, 1.15],
    [60.2, -92.0, 1.1],
    [60.5, -24.5, 1.08],
    [35.0, -37.5, 1.05],
    [15.4, -39.5, 1.12],
    [15.6, -54.0, 1.0],
    [15.5, -76.0, 1.1],
    [60.4, -108.0, 1.06],
    [86.5, 42.5, 1.14],
    [86.5, 62.5, 1.06],
  ];

  for (let i = 0; i < curatedJacarandas.length; i += 1) {
    const [tx, tz, sc] = curatedJacarandas[i];
    if (isPointClear(tx, tz, occupiedRects, 1.8)) {
      treePlacements.push({ x: tx, z: tz, scale: sc, isJacaranda: true });
    }
  }

  // Scatter 56+ organic Australian Gum trees & extra Jacarandas across parks, creeks & yards
  let attempts = 0;
  while (treePlacements.length < 74 && attempts < 1400) {
    attempts += 1;
    const x = THREE.MathUtils.lerp(-36, 122, rng());
    const z = THREE.MathUtils.lerp(-178, 124, rng());
    if (!isPointClear(x, z, occupiedRects, 2.5)) continue;

    let tooClose = false;
    for (let j = 0; j < treePlacements.length; j += 1) {
      const dx = treePlacements[j].x - x;
      const dz = treePlacements[j].z - z;
      if (dx * dx + dz * dz < 46) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    treePlacements.push({
      x,
      z,
      scale: 0.85 + rng() * 0.55,
      isJacaranda: rng() < 0.16,
    });
  }

  const treeCount = treePlacements.length;
  const trunkGeom = new THREE.CylinderGeometry(0.18, 0.34, 4.4, 7);
  trunkGeom.translate(0, 2.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const trunksMesh = new THREE.InstancedMesh(trunkGeom, trunkMat, treeCount);
  trunksMesh.castShadow = true;
  trunksMesh.receiveShadow = true;

  const puffsPerTree = 5;
  const puffGeom = new THREE.IcosahedronGeometry(1.55, 1);
  const puffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
  const puffsMesh = new THREE.InstancedMesh(puffGeom, puffMat, treeCount * puffsPerTree);
  puffsMesh.castShadow = true;
  puffsMesh.receiveShadow = true;

  const gumPalette = [0x4c7c48, 0x5c8b52, 0x3f6e44, 0x6b975b, 0x47744c];
  const jacaPalette = [0x8c68d8, 0xa27ee8, 0x9973e2, 0xb89af2];

  const puffOffsets: Array<[number, number, number, number]> = [
    [0, 5.4, 0, 1.18],
    [1.15, 4.7, 0.55, 0.88],
    [-1.12, 4.85, 0.48, 0.92],
    [0.42, 4.65, -1.08, 0.86],
    [-0.58, 5.2, -0.82, 0.82],
  ];

  let puffIdx = 0;
  for (let i = 0; i < treeCount; i += 1) {
    const t = treePlacements[i];
    const yaw = rng() * Math.PI * 2;
    const tiltX = (rng() - 0.5) * 0.08;
    const tiltZ = (rng() - 0.5) * 0.08;

    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(tiltX, yaw, tiltZ);
    dummy.scale.set(t.scale, t.scale * (0.95 + rng() * 0.25), t.scale);
    dummy.updateMatrix();
    trunksMesh.setMatrixAt(i, dummy.matrix);

    tmpColor.setHex(t.isJacaranda ? 0x7c6a5a : rng() > 0.4 ? 0xc8c0b1 : 0xb3ab9c);
    trunksMesh.setColorAt(i, tmpColor);

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const palette = t.isJacaranda ? jacaPalette : gumPalette;

    for (let p = 0; p < puffsPerTree; p += 1) {
      const [ox, oy, oz, os] = puffOffsets[p];
      const rx = (ox * cosY - oz * sinY) * t.scale;
      const rz = (ox * sinY + oz * cosY) * t.scale;

      dummy.position.set(t.x + rx, oy * t.scale, t.z + rz);
      dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
      const s = os * t.scale;
      dummy.scale.set(s * 1.1, s * 0.85, s * 1.1);
      dummy.updateMatrix();
      puffsMesh.setMatrixAt(puffIdx, dummy.matrix);

      tmpColor.setHex(palette[Math.floor(rng() * palette.length)]);
      puffsMesh.setColorAt(puffIdx, tmpColor);
      puffIdx += 1;
    }
  }

  trunksMesh.instanceMatrix.needsUpdate = true;
  if (trunksMesh.instanceColor) trunksMesh.instanceColor.needsUpdate = true;
  puffsMesh.instanceMatrix.needsUpdate = true;
  if (puffsMesh.instanceColor) puffsMesh.instanceColor.needsUpdate = true;
  streetGroup.add(trunksMesh);
  streetGroup.add(puffsMesh);

  // --- B. Purple Fallen Jacaranda Blossom Carpets ---
  const carpetTex = createJacarandaCarpetTexture();
  const carpetGeom = new THREE.PlaneGeometry(6.8, 6.8);
  carpetGeom.rotateX(-Math.PI / 2);
  const carpetMat = new THREE.MeshStandardMaterial({
    map: carpetTex,
    transparent: true,
    opacity: 0.9,
    roughness: 0.95,
    depthWrite: false,
  });

  const carpetSpots: Array<[number, number, number]> = [];
  for (let i = 0; i < treePlacements.length; i += 1) {
    if (treePlacements[i].isJacaranda) {
      carpetSpots.push([treePlacements[i].x, treePlacements[i].z, treePlacements[i].scale * 1.05]);
    }
  }
  const extraCarpets: Array<[number, number, number]> = [
    [14.5, 4.0, 0.88],
    [14.5, -2.5, 0.82],
    [35.2, 66.2, 0.72],
    [48.5, 66.4, 0.72],
    [65.5, 66.2, 0.76],
    [11.5, 36.2, 0.78],
  ];
  for (let i = 0; i < extraCarpets.length; i += 1) {
    carpetSpots.push(extraCarpets[i]);
  }

  for (let i = 0; i < carpetSpots.length; i += 1) {
    const [cx, cz, sc] = carpetSpots[i];
    const patch = new THREE.Mesh(carpetGeom, carpetMat);
    patch.position.set(cx, 0.04, cz);
    patch.rotation.y = rng() * Math.PI * 2;
    patch.scale.set(sc, 1, sc);
    streetGroup.add(patch);
  }

  // --- C. 168 Instanced Aussie Native Shrubs & Flowers (Bottlebrush, Wattle, Agapanthus!) ---
  const shrubPoints: Array<{ x: number; z: number; kind: 0 | 1 | 2; scale: number }> = [];

  const curatedShrubSpots: Array<[number, number]> = [
    [4.8, -152], [4.8, -150], [4.8, -148], [4.8, -147],
    [4.8, -140.5], [4.8, -138.5], [4.8, -136.5],
    [-13.8, -150], [-13.8, -146], [-13.8, -142], [-13.8, -139],
    [59.8, -76], [59.8, -68], [59.8, -48], [59.8, -40],
    [92.5, -74], [92.5, -62], [92.5, -45], [92.5, -36],
    [35.4, -80], [35.4, -70], [35.4, -56], [35.4, -46],
    [18.2, -80], [18.2, -68], [18.2, -52], [18.2, -44],
    [35.0, 86.2], [44.0, 86.2], [58.0, 86.2], [74.0, 86.2],
  ];
  for (let i = 0; i < curatedShrubSpots.length; i += 1) {
    const [sx, sz] = curatedShrubSpots[i];
    shrubPoints.push({
      x: sx,
      z: sz,
      kind: (i % 3) as 0 | 1 | 2,
      scale: 0.78 + rng() * 0.45,
    });
  }

  let shrubAttempts = 0;
  while (shrubPoints.length < 168 && shrubAttempts < 2200) {
    shrubAttempts += 1;
    const x = THREE.MathUtils.lerp(-16, 114, rng());
    const z = THREE.MathUtils.lerp(-176, 120, rng());
    if (!isPointClear(x, z, occupiedRects, 0.9)) continue;
    shrubPoints.push({
      x,
      z,
      kind: Math.floor(rng() * 3) as 0 | 1 | 2,
      scale: 0.72 + rng() * 0.58,
    });
  }

  const shrubCount = shrubPoints.length;
  const bushGeom = new THREE.DodecahedronGeometry(0.68, 1);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const bushMesh = new THREE.InstancedMesh(bushGeom, bushMat, shrubCount);

  const bloomGeom = new THREE.IcosahedronGeometry(0.24, 0);
  const bloomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
  const bloomsPerShrub = 3;
  const bloomMesh = new THREE.InstancedMesh(bloomGeom, bloomMat, shrubCount * bloomsPerShrub);

  const bushGreens = [0x3d723d, 0x4b8247, 0x35643b];
  // 0 = Crimson Bottlebrush, 1 = Golden Wattle, 2 = Purple Agapanthus
  const bloomHexes = [0xd92b3a, 0xf5c52b, 0x845ec2];

  let bIdx = 0;
  for (let i = 0; i < shrubCount; i += 1) {
    const sp = shrubPoints[i];
    dummy.position.set(sp.x, 0.42 * sp.scale, sp.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(sp.scale * 1.15, sp.scale * 0.82, sp.scale * 1.15);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(i, dummy.matrix);

    tmpColor.setHex(bushGreens[sp.kind]);
    bushMesh.setColorAt(i, tmpColor);

    for (let k = 0; k < bloomsPerShrub; k += 1) {
      const ang = (k / bloomsPerShrub) * Math.PI * 2 + i * 0.7;
      const dist = 0.36 * sp.scale;
      const heightBoost = sp.kind === 2 ? 0.96 : 0.72;
      dummy.position.set(
        sp.x + Math.cos(ang) * dist,
        heightBoost * sp.scale,
        sp.z + Math.sin(ang) * dist
      );
      dummy.rotation.set(rng(), rng(), rng());
      if (sp.kind === 0) {
        dummy.scale.set(sp.scale * 0.7, sp.scale * 1.45, sp.scale * 0.7);
      } else {
        dummy.scale.setScalar(sp.scale * 0.95);
      }
      dummy.updateMatrix();
      bloomMesh.setMatrixAt(bIdx, dummy.matrix);

      tmpColor.setHex(bloomHexes[sp.kind]);
      bloomMesh.setColorAt(bIdx, tmpColor);
      bIdx += 1;
    }
  }
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  bloomMesh.instanceMatrix.needsUpdate = true;
  if (bloomMesh.instanceColor) bloomMesh.instanceColor.needsUpdate = true;
  streetGroup.add(bushMesh);
  streetGroup.add(bloomMesh);

  // --- D. Classic Sydney Street Details ---

  // 1. Iconic 3-Colour Australian Council Wheelie Bins (Red, Yellow, Green lids!)
  const binBodyMat = new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.7 });
  const binLidMats = [
    new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.5 }), // Red general waste
    new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.5 }), // Yellow recycling
    new THREE.MeshStandardMaterial({ color: 0x3b8c47, roughness: 0.5 }), // Green garden organics
  ];
  const binClusters: Array<[number, number]> = [
    [71.5, 64.8],
    [55.5, 64.8],
    [39.8, 64.8],
  ];

  for (let c = 0; c < binClusters.length; c += 1) {
    const [bx, bz] = binClusters[c];
    for (let k = 0; k < 3; k += 1) {
      const bin = new THREE.Group();
      bin.position.set(bx + (k - 1) * 0.56, 0, bz);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.88, 0.46), binBodyMat);
      body.position.y = 0.48;
      body.castShadow = true;
      bin.add(body);

      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.5), binLidMats[k]);
      lid.position.set(0, 0.95, 0);
      lid.rotation.x = 0.06;
      bin.add(lid);

      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 8), binBodyMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.11, 0.18);
      bin.add(wheel);

      streetGroup.add(bin);
    }
  }

  // 2. Red Australia Post Street Posting Box near Oxford St shops (x: 17.5, z: 59.0)
  const postBox = new THREE.Group();
  postBox.position.set(17.5, 0, 59.0);

  const ausPostRed = new THREE.MeshStandardMaterial({ color: 0xcc1f26, roughness: 0.42 });
  const ausPostDark = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.7 });
  const ausPostPlate = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.6 });
  const ausPostGold = new THREE.MeshStandardMaterial({ color: 0xf7c948, roughness: 0.5 });

  const postPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.56), ausPostDark);
  postPlinth.position.y = 0.12;
  postBox.add(postPlinth);

  const postBody = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.05, 0.5), ausPostRed);
  postBody.position.y = 0.76;
  postBody.castShadow = true;
  postBox.add(postBody);

  const postCap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.56), ausPostRed);
  postCap.position.y = 1.32;
  postCap.rotation.x = -0.1;
  postBox.add(postCap);

  const mailSlot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), ausPostDark);
  mailSlot.position.set(0, 1.08, 0.25);
  postBox.add(mailSlot);

  const infoPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.04), ausPostPlate);
  infoPlate.position.set(0, 0.78, 0.25);
  postBox.add(infoPlate);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.52), ausPostGold);
  stripe.position.y = 1.22;
  postBox.add(stripe);

  streetGroup.add(postBox);

  // 3. Timber Sydney Streetlight / Power Poles strictly on grass verges (zero road/driveway blocks)
  const poleWoodMat = new THREE.MeshStandardMaterial({ color: 0x6f523a, roughness: 0.92 });
  const poleMetalMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ad,
    metalness: 0.55,
    roughness: 0.4,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffd77a,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });

  const poleSpecs: Array<[number, number, number]> = [
    // Oxford St south nature strip (clear of z: 51..64.5 and driveways 40..46, 56..61, 72..77)
    [79.0, 65.4, Math.PI],
    [66.5, 65.4, Math.PI],
    [50.5, 65.4, Math.PI],
    [34.0, 65.4, Math.PI],
    // Pembroke St east grass verge
    [14.2, 34.0, -Math.PI / 2],
    [14.2, 14.0, -Math.PI / 2],
    [14.2, -8.0, -Math.PI / 2],
    // Norfolk Rd west & east verges (strictly clear of road 38..50 & footpath 49..55)
    [36.6, -26.0, Math.PI / 2],
    [36.6, -54.0, Math.PI / 2],
    [36.6, -86.0, Math.PI / 2],
    [36.6, -116.0, Math.PI / 2],
    [56.6, -36.0, -Math.PI / 2],
    [56.6, -74.0, -Math.PI / 2],
    [56.6, -108.0, -Math.PI / 2],
    [56.6, -140.0, -Math.PI / 2],
  ];

  for (let i = 0; i < poleSpecs.length; i += 1) {
    const [px, pz, rotY] = poleSpecs[i];
    const pole = new THREE.Group();
    pole.position.set(px, 0, pz);
    pole.rotation.y = rotY;

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 7), poleWoodMat);
    shaft.position.y = 3.8;
    shaft.castShadow = true;
    pole.add(shaft);

    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.12), poleWoodMat);
    crossArm.position.y = 7.1;
    pole.add(crossArm);

    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.45, 6), poleMetalMat);
    bracket.rotation.x = Math.PI / 2 - 0.25;
    bracket.position.set(0, 6.45, 0.65);
    pole.add(bracket);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.56), poleMetalMat);
    hood.position.set(0, 6.66, 1.32);
    pole.add(hood);

    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lanternMat);
    glow.scale.set(1, 0.55, 1.3);
    glow.position.set(0, 6.56, 1.34);
    pole.add(glow);

    streetGroup.add(pole);
  }

  // 4. Park Picnic Tables along Epping Oval & Pembroke Green Verge
  const picnicWoodMat = new THREE.MeshStandardMaterial({ color: 0xa67449, roughness: 0.86 });
  const picnicCoords: Array<[number, number, number]> = [
    [60.8, -82, 0.15],
    [91.8, -80, -0.2],
    [91.5, -36, 0.3],
    [15.6, 16, Math.PI / 2],
    [15.6, -12, Math.PI / 2],
  ];
  for (let i = 0; i < picnicCoords.length; i += 1) {
    const [tx, tz, rot] = picnicCoords[i];
    const table = new THREE.Group();
    table.position.set(tx, 0, tz);
    table.rotation.y = rot;

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.92), picnicWoodMat);
    top.position.y = 0.78;
    top.castShadow = true;
    table.add(top);

    for (const side of [-1, 1]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.34), picnicWoodMat);
      seat.position.set(0, 0.44, side * 0.74);
      table.add(seat);

      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 1.45), picnicWoodMat);
      leg.position.set(side * 0.75, 0.39, 0);
      table.add(leg);
    }
    streetGroup.add(table);
  }

  root.add(streetGroup);
}

/**
 * 8. Living Animated Sky Flock (8 Australian Sulphur-Crested Cockatoos!)
 */
function buildCockatooFlock(root: THREE.Group, rng: () => number): CockatooAgent[] {
  const flockGroup = new THREE.Group();
  const agents: CockatooAgent[] = [];

  const whiteFeatherMat = new THREE.MeshStandardMaterial({
    color: 0xfbfbfa,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const crestYellowMat = new THREE.MeshStandardMaterial({
    color: 0xffe033,
    emissive: 0x665200,
    emissiveIntensity: 0.18,
    roughness: 0.5,
  });
  const underwingMat = new THREE.MeshStandardMaterial({
    color: 0xfff4ad,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6 });

  const bodyGeom = new THREE.ConeGeometry(0.24, 1.05, 7);
  bodyGeom.rotateX(Math.PI / 2);

  const headGeom = new THREE.SphereGeometry(0.2, 8, 6);
  const crestGeom = new THREE.ConeGeometry(0.08, 0.36, 5);
  const beakGeom = new THREE.ConeGeometry(0.07, 0.18, 5);
  beakGeom.rotateX(Math.PI / 2);
  const tailGeom = new THREE.BoxGeometry(0.24, 0.04, 0.48);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.18);
  wingShape.quadraticCurveTo(0.65, 0.28, 1.25, 0.05);
  wingShape.quadraticCurveTo(0.85, -0.26, 0, -0.2);
  wingShape.closePath();
  const wingGeom = new THREE.ShapeGeometry(wingShape);
  wingGeom.rotateX(-Math.PI / 2);

  const birdCount = 8;
  for (let i = 0; i < birdCount; i += 1) {
    const bird = new THREE.Group();

    const body = new THREE.Mesh(bodyGeom, whiteFeatherMat);
    bird.add(body);

    const head = new THREE.Mesh(headGeom, whiteFeatherMat);
    head.position.set(0, 0.08, 0.48);
    bird.add(head);

    // Iconic bright sulphur-yellow crest
    const crest = new THREE.Mesh(crestGeom, crestYellowMat);
    crest.position.set(0, 0.28, 0.42);
    crest.rotation.x = -0.65;
    bird.add(crest);

    const beak = new THREE.Mesh(beakGeom, beakMat);
    beak.position.set(0, 0.02, 0.7);
    bird.add(beak);

    const tail = new THREE.Mesh(tailGeom, whiteFeatherMat);
    tail.position.set(0, 0.0, -0.62);
    bird.add(tail);

    const rightWing = new THREE.Group();
    rightWing.position.set(0.14, 0.04, 0.05);
    const rwTop = new THREE.Mesh(wingGeom, whiteFeatherMat);
    const rwUnder = new THREE.Mesh(wingGeom, underwingMat);
    rwUnder.position.y = -0.015;
    rightWing.add(rwTop, rwUnder);
    bird.add(rightWing);

    const leftWing = new THREE.Group();
    leftWing.position.set(-0.14, 0.04, 0.05);
    const lwTop = new THREE.Mesh(wingGeom, whiteFeatherMat);
    lwTop.scale.x = -1;
    const lwUnder = new THREE.Mesh(wingGeom, underwingMat);
    lwUnder.scale.x = -1;
    lwUnder.position.y = -0.015;
    leftWing.add(lwTop, lwUnder);
    bird.add(leftWing);

    bird.scale.setScalar(1.32 + rng() * 0.22);
    flockGroup.add(bird);

    agents.push({
      root: bird,
      leftWing,
      rightWing,
      orbitCenterX: 34 + (rng() - 0.5) * 20,
      orbitCenterZ: -45 + (rng() - 0.5) * 26,
      radiusX: 44 + (i % 3) * 11 + rng() * 8,
      radiusZ: 56 + (i % 2) * 14 + rng() * 10,
      baseY: 26.5 + rng() * 9.0,
      bobAmp: 1.1 + rng() * 1.1,
      speed: 0.14 + rng() * 0.045,
      angleOffset: (i / birdCount) * Math.PI * 2 + rng() * 0.35,
      flapPhase: rng() * Math.PI * 2,
      flapRate: 8.5 + rng() * 2.2,
      glideOffset: rng() * Math.PI * 2,
    });
  }

  root.add(flockGroup);
  return agents;
}

/**
 * Builds the complete sunlit Sydney suburb scenery for Epping Safe Walk
 * and returns a lightweight 60-FPS animation controller.
 */
export function buildRichEppingScenery(scene: THREE.Scene): EppingSceneryController {
  const sceneryRoot = new THREE.Group();
  sceneryRoot.name = 'EppingRichScenery';

  const rng = createRng(2121042);
  const occupiedRects: Rect2D[] = BASE_EXCLUDED_RECTS.map((r) => ({ ...r }));

  // 1. Layered Rolling Sydney Hills & Horizon Perimeter
  buildRollingSydneyHills(sceneryRoot, rng);

  // 2. Epping Town Centre & Station Modern Skyline
  buildEppingTownCentreSkyline(sceneryRoot);

  // 3. Dense Lived-In Epping Suburbia
  const { hillsHoistHeads } = buildSuburbanHouses(sceneryRoot, occupiedRects);

  // 4. Shimmering Devlins Creek Bushland Stream
  const { waterTex, shimmerMat, swayingReeds } = buildDevlinsCreek(sceneryRoot, rng);

  // 5. Epping Oval Alive
  const { swingPivots } = buildEppingOval(sceneryRoot);

  // 6. Epping Public School Campus Enrichment
  const { buntingFlags } = buildSchoolCampusEnrichment(sceneryRoot);

  // 7. Authentic Aussie Streetscape & Botanical Richness
  buildBotanicalAndStreetscape(sceneryRoot, occupiedRects, rng);

  // 8. Living Animated Sky Flock (Sulphur-Crested Cockatoos!)
  const cockatoos = buildCockatooFlock(sceneryRoot, rng);

  scene.add(sceneryRoot);

  return {
    update(elapsedSec: number, dt: number): void {
      const safeDt = Math.min(Math.max(dt, 0), 0.1);

      // Animate Devlins Creek flowing water & sunlit shimmer
      waterTex.offset.y = (waterTex.offset.y - safeDt * 0.16) % 1;
      shimmerMat.opacity = 0.22 + 0.11 * Math.sin(elapsedSec * 2.4);

      // Gentle breeze on creek cattail reed tufts
      for (let i = 0; i < swayingReeds.length; i += 1) {
        swayingReeds[i].rotation.z = Math.sin(elapsedSec * 1.7 + i * 1.1) * 0.075;
      }

      // Lazy warm breeze spin on suburban Hills Hoist clotheslines
      for (let i = 0; i < hillsHoistHeads.length; i += 1) {
        hillsHoistHeads[i].rotation.y = Math.sin(elapsedSec * 0.45 + i * 1.3) * 0.55;
      }

      // Soft playground swing sway
      for (let i = 0; i < swingPivots.length; i += 1) {
        swingPivots[i].rotation.x = Math.sin(elapsedSec * 1.85 + i * 1.4) * 0.14;
      }

      // Subtle local flutter on colourful school bunting flags
      for (let i = 0; i < buntingFlags.length; i += 1) {
        buntingFlags[i].rotation.z = Math.sin(elapsedSec * 3.4 + i * 0.65) * 0.16;
      }

      // Circling Australian Sulphur-Crested Cockatoo flock
      for (let i = 0; i < cockatoos.length; i += 1) {
        const bird = cockatoos[i];
        const angle = bird.angleOffset + elapsedSec * bird.speed;
        const x = bird.orbitCenterX + Math.cos(angle) * bird.radiusX;
        const z = bird.orbitCenterZ + Math.sin(angle) * bird.radiusZ;
        const y = bird.baseY + Math.sin(elapsedSec * 0.75 + bird.glideOffset) * bird.bobAmp;

        const vx = -Math.sin(angle) * bird.radiusX * bird.speed;
        const vz = Math.cos(angle) * bird.radiusZ * bird.speed;

        bird.root.position.set(x, y, z);
        bird.root.rotation.y = Math.atan2(vx, vz);
        bird.root.rotation.z = 0.24 + Math.sin(elapsedSec * 0.9 + bird.glideOffset) * 0.08;

        bird.flapPhase += safeDt * bird.flapRate;
        const glideBlend = THREE.MathUtils.clamp(
          Math.sin(elapsedSec * 0.55 + bird.glideOffset) * 1.4 + 0.45,
          0.12,
          1.0
        );
        const flapAngle = Math.sin(bird.flapPhase) * 0.62 * glideBlend + 0.08;
        bird.rightWing.rotation.z = flapAngle;
        bird.leftWing.rotation.z = -flapAngle;
      }
    },
  };
}
