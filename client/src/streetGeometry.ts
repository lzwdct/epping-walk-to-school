import * as THREE from 'three';

export interface StreetGeometryResult {
  reverseLightMats: THREE.MeshStandardMaterial[];
  reversingCarGroup: THREE.Group;
}

type SlopeDirection = '+x' | '-x' | '+z' | '-z';

// Strictly layered vertical elevations (metres) — zero Z-fighting guaranteed
const Y_GRASS = 0.0;
const Y_NATURE_STRIP = 0.008;
const Y_ROAD_EW = 0.014;
const Y_ROAD_NS = 0.020;
const Y_INTERSECTION = 0.026;
const Y_GUTTER = 0.028;
const Y_LANE_PAINT = 0.031;
const Y_CROSSING_PAINT = 0.033;

const SLAB_HEIGHT = 0.070;
const Y_SLAB_CENTER = 0.042;
const Y_SLAB_TOP = Y_SLAB_CENTER + SLAB_HEIGHT / 2; // 0.077
const Y_TGSI = 0.081;

const KERB_HEIGHT = 0.095;
const KERB_WIDTH = 0.24;
const GUTTER_WIDTH = 0.56;

// ─── Procedural Canvas Textures ──────────────────────────────────────────────

function makeRepeatingTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  return tex;
}

function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6da34d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const tone = i % 3 === 0 ? '#7ab259' : i % 3 === 1 ? '#5e9240' : '#85bc62';
    ctx.fillStyle = tone;
    ctx.fillRect(x, y, 2, 4);
  }
  return makeRepeatingTexture(canvas, 48, 54);
}

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3c4047';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = (i * 97) % 256;
    const y = (i * 53) % 256;
    const v = 50 + (i % 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  return makeRepeatingTexture(canvas, 1, 1);
}

function createFootpathConcreteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dbd6cc';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle brushed sandstone-grey aggregate
  for (let i = 0; i < 1400; i++) {
    const x = (i * 67) % 256;
    const y = (i * 113) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(130,124,112,0.14)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Council slab expansion joints (1.5m x 1.5m feel)
  ctx.strokeStyle = 'rgba(125, 119, 108, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 253, 253);
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  return makeRepeatingTexture(canvas, 1, 1);
}

function createCrossoverConcreteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c9c3b8';
  ctx.fillRect(0, 0, 256, 256);

  // Brushed broom-finish grooves
  ctx.strokeStyle = 'rgba(110, 105, 96, 0.16)';
  ctx.lineWidth = 1;
  for (let y = 4; y < 256; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Heavy-duty council saw-cut expansion borders
  ctx.strokeStyle = '#8b857a';
  ctx.lineWidth = 7;
  ctx.strokeRect(3.5, 3.5, 249, 249);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  return makeRepeatingTexture(canvas, 1, 1);
}

function createHomeTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4b898';
  ctx.fillRect(0, 0, 256, 256);

  const cell = 64;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const alt = (gx + gy) % 2 === 0;
      ctx.fillStyle = alt ? '#c97b59' : '#e2ccb0';
      ctx.fillRect(gx * cell + 3, gy * cell + 3, cell - 6, cell - 6);
    }
  }
  return makeRepeatingTexture(canvas, 2, 4);
}

function createTgsiTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f2c318';
  ctx.fillRect(0, 0, 128, 128);

  // Australian TGSI raised hazard dome grid
  for (let gx = 16; gx < 128; gx += 32) {
    for (let gy = 16; gy < 128; gy += 32) {
      ctx.fillStyle = '#c79706';
      ctx.beginPath();
      ctx.arc(gx + 1.5, gy + 2, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe052';
      ctx.beginPath();
      ctx.arc(gx, gy, 6.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return makeRepeatingTexture(canvas, 1, 1);
}

// ─── Geometry Helpers ────────────────────────────────────────────────────────

function addFlatRect(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  material: THREE.Material,
  receiveShadow = true
): THREE.Mesh {
  const w = Math.abs(x1 - x0);
  const d = Math.abs(z1 - z0);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addConcreteSlab(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  baseTexture: THREE.CanvasTexture,
  tileScale: number,
  colorHex = 0xffffff
): THREE.Mesh {
  const w = Math.abs(x1 - x0);
  const d = Math.abs(z1 - z0);
  const tex = baseTexture.clone();
  tex.needsUpdate = true;
  tex.repeat.set(Math.max(0.5, w / tileScale), Math.max(0.5, d / tileScale));

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    color: colorHex,
    roughness: 0.88,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, SLAB_HEIGHT, d), mat);
  mesh.position.set((x0 + x1) / 2, Y_SLAB_CENTER, (z0 + z1) / 2);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addKerbSegment(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  kerbMat: THREE.Material
): void {
  const w = Math.abs(x1 - x0);
  const d = Math.abs(z1 - z0);
  if (w < 0.05 || d < 0.05) return;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, KERB_HEIGHT, d), kerbMat);
  mesh.position.set((x0 + x1) / 2, KERB_HEIGHT / 2, (z0 + z1) / 2);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

/**
 * Builds a clean sloped concrete wedge ramp descending from topY down to bottomY
 * along the specified cardinal direction, eliminating harsh kerb steps.
 */
function addSlopedRamp(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  slopeDir: SlopeDirection,
  topY: number,
  bottomY: number,
  material: THREE.Material
): THREE.Mesh {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minZ = Math.min(z0, z1);
  const maxZ = Math.max(z0, z1);
  const baseY = 0.012;

  const yNW = slopeDir === '+x' || slopeDir === '+z' ? topY : bottomY;
  const yNE = slopeDir === '-x' || slopeDir === '+z' ? topY : bottomY;
  const ySW = slopeDir === '+x' || slopeDir === '-z' ? topY : bottomY;
  const ySE = slopeDir === '-x' || slopeDir === '-z' ? topY : bottomY;

  // Vertices for top sloped face + side skirts
  const positions = new Float32Array([
    // Top sloped quad (two CCW triangles facing +Y)
    minX, yNW, minZ,
    minX, ySW, maxZ,
    maxX, ySE, maxZ,

    minX, yNW, minZ,
    maxX, ySE, maxZ,
    maxX, yNE, minZ,

    // West side face
    minX, baseY, minZ,
    minX, baseY, maxZ,
    minX, ySW, maxZ,

    minX, baseY, minZ,
    minX, ySW, maxZ,
    minX, yNW, minZ,

    // East side face
    maxX, baseY, maxZ,
    maxX, baseY, minZ,
    maxX, yNE, minZ,

    maxX, baseY, maxZ,
    maxX, yNE, minZ,
    maxX, ySE, maxZ,

    // North side face
    maxX, baseY, minZ,
    minX, baseY, minZ,
    minX, yNW, minZ,

    maxX, baseY, minZ,
    minX, yNW, minZ,
    maxX, yNE, minZ,

    // South side face
    minX, baseY, maxZ,
    maxX, baseY, maxZ,
    maxX, ySE, maxZ,

    minX, baseY, maxZ,
    maxX, ySE, maxZ,
    minX, ySW, maxZ,
  ]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, material);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTgsiPad(
  parent: THREE.Object3D,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  tgsiBaseTex: THREE.CanvasTexture
): void {
  const w = Math.abs(x1 - x0);
  const d = Math.abs(z1 - z0);
  const tex = tgsiBaseTex.clone();
  tex.needsUpdate = true;
  tex.repeat.set(Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(d * 2)));

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.62,
    metalness: 0.04,
  });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.008, d), mat);
  pad.position.set((x0 + x1) / 2, Y_TGSI, (z0 + z1) / 2);
  pad.receiveShadow = true;
  parent.add(pad);
}

function addDashedLineX(
  parent: THREE.Object3D,
  xStart: number,
  xEnd: number,
  z: number,
  paintMat: THREE.Material,
  dashLen = 2.6,
  gapLen = 2.6
): void {
  const minX = Math.min(xStart, xEnd);
  const maxX = Math.max(xStart, xEnd);
  for (let x = minX; x + dashLen <= maxX; x += dashLen + gapLen) {
    addFlatRect(parent, x, x + dashLen, z - 0.085, z + 0.085, Y_LANE_PAINT, paintMat, false);
  }
}

function addDashedLineZ(
  parent: THREE.Object3D,
  x: number,
  zStart: number,
  zEnd: number,
  paintMat: THREE.Material,
  dashLen = 2.6,
  gapLen = 2.6
): void {
  const minZ = Math.min(zStart, zEnd);
  const maxZ = Math.max(zStart, zEnd);
  for (let z = minZ; z + dashLen <= maxZ; z += dashLen + gapLen) {
    addFlatRect(parent, x - 0.085, x + 0.085, z, z + dashLen, Y_LANE_PAINT, paintMat, false);
  }
}

// ─── Federation Side Carports & Reversing Ute ────────────────────────────────

function addSideCarport(
  parent: THREE.Object3D,
  cx: number,
  cz: number,
  facingNorth: boolean
): void {
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  if (!facingNorth) {
    group.rotation.y = Math.PI;
  }

  const brickMat = new THREE.MeshStandardMaterial({ color: 0xa4523a, roughness: 0.85 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb65537, roughness: 0.78 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c7, roughness: 0.65 });

  // Rear brick garage enclosure wall + roller door backdrop
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.7, 0.35), brickMat);
  backWall.position.set(0, 1.35, 2.2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Subtle ribbed garage roller door recess
  const rollerDoor = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.2, 0.12), doorMat);
  rollerDoor.position.set(0, 1.15, 1.98);
  group.add(rollerDoor);

  // 4 Federation brick/timber carport posts
  const postPositions: [number, number][] = [
    [-1.78, -2.0],
    [1.78, -2.0],
    [-1.78, 2.0],
    [1.78, 2.0],
  ];
  for (const [px, pz] of postPositions) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 0.32), brickMat);
    base.position.set(px, 0.45, pz);
    base.castShadow = true;
    group.add(base);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.85, 0.16), timberMat);
    post.position.set(px, 1.8, pz);
    post.castShadow = true;
    group.add(post);
  }

  // Cream fascia beam frame
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.24, 4.7), timberMat);
  fascia.position.set(0, 2.74, 0.1);
  fascia.castShadow = true;
  group.add(fascia);

  // Terracotta pitched Federation roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.35, 1.15, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.0, 1.0, 1.14);
  roof.position.set(0, 3.42, 0.1);
  roof.castShadow = true;
  group.add(roof);

  parent.add(group);
}

function buildReversingUte(
  x: number,
  z: number
): { reversingCarGroup: THREE.Group; reverseLightMats: THREE.MeshStandardMaterial[] } {
  const ute = new THREE.Group();
  // Positioned cleanly on Neighbour #1's driveway (y = Y_SLAB_TOP),
  // rear bumper facing North (-Z) toward Oxford St footpath
  ute.position.set(x, Y_SLAB_TOP, z);

  const bodyRedMat = new THREE.MeshStandardMaterial({
    color: 0xc92a2a,
    roughness: 0.36,
    metalness: 0.24,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.78 });
  const trayBedMat = new THREE.MeshStandardMaterial({ color: 0x353941, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x22384c,
    roughness: 0.15,
    metalness: 0.55,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce2e8,
    roughness: 0.25,
    metalness: 0.75,
  });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.9 });
  const tailRedMat = new THREE.MeshStandardMaterial({
    color: 0xd91c1c,
    emissive: 0x660808,
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffe08a,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  // Lower chassis + bonnet (+Z = front facing garage, -Z = tailgate facing footpath)
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.72, 4.45), bodyRedMat);
  lowerBody.position.set(0, 0.72, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  ute.add(lowerBody);

  // Dual-cab cabin (forward half, z = +0.25..+1.35)
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.68, 1.85), bodyRedMat);
  cabin.position.set(0, 1.38, 0.45);
  cabin.castShadow = true;
  ute.add(cabin);

  // Tinted windscreen & side windows
  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.48, 1.56), glassMat);
  glassBand.position.set(0, 1.4, 0.45);
  ute.add(glassBand);

  // Rear ute tray recess (rear half, z = -2.1..-0.55)
  const trayFloor = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.16, 1.55), trayBedMat);
  trayFloor.position.set(0, 1.06, -1.35);
  ute.add(trayFloor);

  // Aussie chrome sports rollbar behind cabin
  const rollbarLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.68, 10), chromeMat);
  rollbarLeft.position.set(-0.78, 1.36, -0.58);
  ute.add(rollbarLeft);
  const rollbarRight = rollbarLeft.clone();
  rollbarRight.position.x = 0.78;
  ute.add(rollbarRight);
  const rollbarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.62, 10), chromeMat);
  rollbarTop.rotation.z = Math.PI / 2;
  rollbarTop.position.set(0, 1.68, -0.58);
  ute.add(rollbarTop);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, 0.2), darkTrimMat);
  frontBumper.position.set(0, 0.44, 2.24);
  ute.add(frontBumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, 0.2), darkTrimMat);
  rearBumper.position.set(0, 0.44, -2.24);
  ute.add(rearBumper);

  // Front grille & headlights (+Z)
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 0.08), darkTrimMat);
  grille.position.set(0, 0.76, 2.23);
  ute.add(grille);

  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), headlightMat);
    hl.position.set(sx, 0.82, 2.23);
    ute.add(hl);
  }

  // Rear red tail-lights + BRIGHT WHITE REVERSING LIGHTS (-Z, facing Oxford St footpath!)
  const reverseLightMats: THREE.MeshStandardMaterial[] = [];
  for (const sx of [-0.76, 0.76]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.08), tailRedMat);
    tail.position.set(sx, 0.88, -2.24);
    ute.add(tail);

    const revMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    reverseLightMats.push(revMat);

    const revLamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.17, 0.1), revMat);
    revLamp.position.set(sx, 0.66, -2.25);
    ute.add(revLamp);
  }

  // 4 Wheels resting cleanly on y = 0 (driveway surface)
  const wheelGeom = new THREE.CylinderGeometry(0.37, 0.37, 0.26, 16);
  const rimGeom = new THREE.CylinderGeometry(0.21, 0.21, 0.28, 12);
  const wheelCoords: [number, number][] = [
    [-0.94, 1.38],
    [0.94, 1.38],
    [-0.94, -1.32],
    [0.94, -1.32],
  ];
  for (const [wx, wz] of wheelCoords) {
    const tyre = new THREE.Mesh(wheelGeom, tyreMat);
    tyre.rotation.z = Math.PI / 2;
    tyre.position.set(wx, 0.37, wz);
    tyre.castShadow = true;
    ute.add(tyre);

    const rim = new THREE.Mesh(rimGeom, chromeMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, 0.37, wz);
    ute.add(rim);
  }

  return { reversingCarGroup: ute, reverseLightMats };
}

// ─── Main Street & Driveway Builder ──────────────────────────────────────────

export function buildPerfectStreetsAndDriveways(scene: THREE.Scene): StreetGeometryResult {
  const streetRoot = new THREE.Group();
  streetRoot.name = 'epping-perfect-streets';
  scene.add(streetRoot);

  // Shared materials
  const grassTex = createGrassTexture();
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.96,
    metalness: 0.0,
  });

  const natureStripMat = new THREE.MeshStandardMaterial({
    color: 0x5d9a44,
    roughness: 0.94,
    metalness: 0.0,
  });

  const asphaltBaseTex = createAsphaltTexture();
  const makeAsphaltMat = (repX: number, repY: number, tint = 0xffffff) => {
    const t = asphaltBaseTex.clone();
    t.needsUpdate = true;
    t.repeat.set(repX, repY);
    return new THREE.MeshStandardMaterial({
      map: t,
      color: tint,
      roughness: 0.88,
      metalness: 0.04,
    });
  };

  const intersectionMat = makeAsphaltMat(3, 3, 0xdedede);
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0xb7b2a8, roughness: 0.86 });
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xd5d0c7, roughness: 0.82 });
  const rampConcreteMat = new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.84 });
  const whitePaintMat = new THREE.MeshStandardMaterial({
    color: 0xf7f5ef,
    roughness: 0.65,
    metalness: 0.02,
  });
  const schoolZoneRedMat = new THREE.MeshStandardMaterial({
    color: 0xd1382c,
    roughness: 0.65,
  });

  const footpathTex = createFootpathConcreteTexture();
  const crossoverTex = createCrossoverConcreteTexture();
  const homeTileTex = createHomeTileTexture();
  const tgsiTex = createTgsiTexture();

  // 1. Base Suburban Grass Plane (340 x 380 at y = 0.000)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(340, 380), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(22, Y_GRASS, -28);
  ground.receiveShadow = true;
  streetRoot.add(ground);

  // 2. Lush Sydney Council Nature Strips (y = 0.008)
  // Along East side of Pembroke St NS (between kerb x=-3.2 and footpath x=-2.1)
  addFlatRect(streetRoot, -3.2, -2.1, 24.4, 51.2, Y_NATURE_STRIP, natureStripMat);
  addFlatRect(streetRoot, -3.2, -2.1, -24.4, 15.6, Y_NATURE_STRIP, natureStripMat);
  // Along North side of Oxford St (segmented around Pembroke footpath & North driveways x=38.5 & x=55.5)
  addFlatRect(streetRoot, 2.1, 36.7, 48.0, 51.2, Y_NATURE_STRIP, natureStripMat);
  addFlatRect(streetRoot, 40.3, 53.7, 48.0, 51.2, Y_NATURE_STRIP, natureStripMat);
  addFlatRect(streetRoot, 57.3, 92.0, 48.0, 51.2, Y_NATURE_STRIP, natureStripMat);
  // Front garden verge strips behind Oxford St South footpath
  addFlatRect(streetRoot, 28.2, 41.1, 64.0, 67.6, Y_NATURE_STRIP, natureStripMat);
  addFlatRect(streetRoot, 44.9, 56.7, 64.0, 67.6, Y_NATURE_STRIP, natureStripMat);
  addFlatRect(streetRoot, 60.5, 66.4, 64.0, 67.6, Y_NATURE_STRIP, natureStripMat);
  addFlatRect(streetRoot, 69.6, 72.7, 64.0, 67.6, Y_NATURE_STRIP, natureStripMat);
  // Along Norfolk Rd East kerb verge (between kerb x=49.4 and footpath x=49.8)
  addFlatRect(streetRoot, 49.4, 49.8, -133.0, -33.6, Y_NATURE_STRIP, natureStripMat);
  addFlatRect(streetRoot, 49.4, 49.8, -178.0, -139.0, Y_NATURE_STRIP, natureStripMat);

  // 3. East-West Asphalt Roadways (y = 0.014)
  // Oxford St (z: 50.8..60.4, clear kerb width 51.2..60.0)
  addFlatRect(streetRoot, -40.0, 96.0, 50.8, 60.4, Y_ROAD_EW, makeAsphaltMat(36, 3));
  // Pembroke Cross Rd (z: 15.3..24.7, clear kerb width 15.6..24.4)
  addFlatRect(streetRoot, -42.0, 34.0, 15.3, 24.7, Y_ROAD_EW, makeAsphaltMat(20, 3));
  // Pembroke St EW (z: -33.6..-24.4)
  addFlatRect(streetRoot, -42.0, 94.0, -33.6, -24.4, Y_ROAD_EW, makeAsphaltMat(34, 3));

  // 4. North-South Asphalt Roadways (y = 0.020)
  // Oxford Side St (T-junction running South from Oxford St, x: 19.4..28.6)
  addFlatRect(streetRoot, 19.4, 28.6, 55.5, 112.0, Y_ROAD_NS, makeAsphaltMat(3, 16));
  // Pembroke St NS (x: -11.8..-3.2)
  addFlatRect(streetRoot, -11.8, -3.2, -68.0, 96.0, Y_ROAD_NS, makeAsphaltMat(3, 42));
  // Norfolk Rd (T-junction running North from Pembroke St EW, x: 38.4..49.6)
  addFlatRect(streetRoot, 38.4, 49.6, -182.0, -29.0, Y_ROAD_NS, makeAsphaltMat(3, 40));

  // 5. Clean Dark-Asphalt Intersection Squares (y = 0.026 — zero overlap lines!)
  const intersections: Array<[number, number, number, number]> = [
    [24.0, 55.5, 9.2, 9.6],   // Oxford St × Oxford Side St
    [-7.5, 55.5, 8.6, 9.6],   // Oxford St × Pembroke St
    [-7.5, 20.0, 8.6, 9.4],   // Pembroke St NS × Pembroke Cross Rd
    [-7.5, -29.0, 8.6, 9.2],  // Pembroke St NS × Pembroke St EW
    [44.0, -29.0, 10.8, 9.2], // Pembroke St EW × Norfolk Rd
  ];
  for (const [ix, iz, iw, id] of intersections) {
    addFlatRect(
      streetRoot,
      ix - iw / 2,
      ix + iw / 2,
      iz - id / 2,
      iz + id / 2,
      Y_INTERSECTION,
      intersectionMat
    );
  }

  // 6. Concrete Kerb Gutters (y = 0.028 — stop cleanly at every intersection & footpath!)
  // Oxford St South gutter (z: 59.44..60.0) — stops at x = 2.1 so it never cuts across Pembroke footpath
  addFlatRect(streetRoot, -38.0, -11.8, 60.0 - GUTTER_WIDTH, 60.0, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, 2.1, 19.4, 60.0 - GUTTER_WIDTH, 60.0, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, 28.6, 94.0, 60.0 - GUTTER_WIDTH, 60.0, Y_GUTTER, gutterMat);
  // Oxford St North gutter (z: 51.2..51.76) — stops at x = 2.1 clear of Pembroke footpath
  addFlatRect(streetRoot, -38.0, -11.8, 51.2, 51.2 + GUTTER_WIDTH, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, 2.1, 94.0, 51.2, 51.2 + GUTTER_WIDTH, Y_GUTTER, gutterMat);
  // Oxford Side St gutters
  addFlatRect(streetRoot, 19.8, 19.8 + GUTTER_WIDTH, 60.3, 110.0, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, 28.2 - GUTTER_WIDTH, 28.2, 60.3, 110.0, Y_GUTTER, gutterMat);
  // Pembroke St NS gutters
  for (const [z0, z1] of [
    [60.3, 94.0],
    [24.7, 50.7],
    [-24.4, 15.3],
    [-66.0, -33.6],
  ]) {
    addFlatRect(streetRoot, -11.8, -11.8 + GUTTER_WIDTH, z0, z1, Y_GUTTER, gutterMat);
    addFlatRect(streetRoot, -3.2 - GUTTER_WIDTH, -3.2, z0, z1, Y_GUTTER, gutterMat);
  }
  // Pembroke Cross Rd gutters
  addFlatRect(streetRoot, -42.0, -11.8, 15.6, 15.6 + GUTTER_WIDTH, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, -42.0, -11.8, 24.4 - GUTTER_WIDTH, 24.4, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, -3.2, 34.0, 15.6, 15.6 + GUTTER_WIDTH, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, -3.2, 34.0, 24.4 - GUTTER_WIDTH, 24.4, Y_GUTTER, gutterMat);
  // Pembroke St EW gutters
  addFlatRect(streetRoot, -42.0, -11.8, -24.4 - GUTTER_WIDTH, -24.4, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, -3.2, 92.0, -24.4 - GUTTER_WIDTH, -24.4, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, -42.0, -11.8, -33.6, -33.6 + GUTTER_WIDTH, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, -3.2, 38.6, -33.6, -33.6 + GUTTER_WIDTH, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, 49.4, 92.0, -33.6, -33.6 + GUTTER_WIDTH, Y_GUTTER, gutterMat);
  // Norfolk Rd gutters
  addFlatRect(streetRoot, 38.6, 38.6 + GUTTER_WIDTH, -180.0, -33.6, Y_GUTTER, gutterMat);
  addFlatRect(streetRoot, 49.4 - GUTTER_WIDTH, 49.4, -180.0, -33.6, Y_GUTTER, gutterMat);

  // 7. Crisp White Dashed Lane Lines (y = 0.031 — straight spans ONLY, avoiding intersections!)
  // Oxford St (center z = 55.6)
  addDashedLineX(streetRoot, -38.0, -13.2, 55.6, whitePaintMat);
  addDashedLineX(streetRoot, 3.2, 18.0, 55.6, whitePaintMat);
  addDashedLineX(streetRoot, 30.2, 92.0, 55.6, whitePaintMat);
  // Oxford Side St (center x = 24.0)
  addDashedLineZ(streetRoot, 24.0, 66.0, 108.0, whitePaintMat);
  // Pembroke St NS (center x = -7.5)
  addDashedLineZ(streetRoot, -7.5, 62.0, 92.0, whitePaintMat);
  addDashedLineZ(streetRoot, -7.5, 26.2, 49.4, whitePaintMat);
  addDashedLineZ(streetRoot, -7.5, -22.6, 13.8, whitePaintMat);
  addDashedLineZ(streetRoot, -7.5, -64.0, -35.4, whitePaintMat);
  // Pembroke Cross Rd (center z = 20.0, breaks cleanly around Zebra Crossing x = -2.5..2.5)
  addDashedLineX(streetRoot, -40.0, -13.2, 20.0, whitePaintMat);
  addDashedLineX(streetRoot, 4.2, 32.0, 20.0, whitePaintMat);
  // Pembroke St EW (center z = -29.0)
  addDashedLineX(streetRoot, -40.0, -13.2, -29.0, whitePaintMat);
  addDashedLineX(streetRoot, -1.8, 37.0, -29.0, whitePaintMat);
  addDashedLineX(streetRoot, 51.0, 90.0, -29.0, whitePaintMat);
  // Norfolk Rd (center x = 44.0, breaks cleanly around School Crossing z = -140..-132)
  addDashedLineZ(streetRoot, 44.0, -130.5, -35.5, whitePaintMat);
  addDashedLineZ(streetRoot, 44.0, -178.0, -141.5, whitePaintMat);

  // 8. Pedestrian Crossing Markings (y = 0.033)
  // Oxford Side St crossing guide dots/bars (z = 60.4..63.6, x = 20.6..27.4)
  for (let x = 21.0; x <= 26.6; x += 1.4) {
    addFlatRect(streetRoot, x, x + 0.75, 60.45, 60.7, Y_CROSSING_PAINT, whitePaintMat, false);
    addFlatRect(streetRoot, x, x + 0.75, 63.3, 63.55, Y_CROSSING_PAINT, whitePaintMat, false);
  }

  // Pembroke Cross Rd Zebra Crossing (x = -1.8..1.8, z = 16.5..23.5)
  for (let z = 16.6; z <= 23.2; z += 1.05) {
    addFlatRect(streetRoot, -1.75, 1.75, z, z + 0.54, Y_CROSSING_PAINT, whitePaintMat, false);
  }
  // Vehicle stop bars approaching Pembroke Zebra Crossing
  addFlatRect(streetRoot, 3.0, 3.35, 15.9, 19.6, Y_CROSSING_PAINT, whitePaintMat, false);

  // Norfolk Rd NSW Children's Crossing (x = 39.4..48.6, z = -138.6..-133.4)
  // Crisp white zebra bars + NSW red safety border stripes
  addFlatRect(streetRoot, 39.3, 48.7, -138.85, -138.55, Y_CROSSING_PAINT, schoolZoneRedMat, false);
  addFlatRect(streetRoot, 39.3, 48.7, -133.45, -133.15, Y_CROSSING_PAINT, schoolZoneRedMat, false);
  for (let x = 39.6; x <= 48.1; x += 1.15) {
    addFlatRect(streetRoot, x, x + 0.62, -138.3, -133.7, Y_CROSSING_PAINT, whitePaintMat, false);
  }
  // Stop lines north and south of Norfolk School Crossing
  addFlatRect(streetRoot, 39.2, 43.7, -131.6, -131.2, Y_CROSSING_PAINT, whitePaintMat, false);
  addFlatRect(streetRoot, 44.3, 48.8, -140.8, -140.4, Y_CROSSING_PAINT, whitePaintMat, false);

  // 9. Non-Overlapping Concrete Footpath Segments, Corner Plazas & Crossovers (top y = 0.077)
  // Home front garden tiled path (stops cleanly at z = 64.0 — zero overlap!)
  addConcreteSlab(streetRoot, 66.4, 69.6, 64.0, 71.2, homeTileTex, 3.2);

  // Oxford St South footpath East span (z: 60.0..64.0) cleanly segmented around 3 driveway crossovers!
  addConcreteSlab(streetRoot, 28.2, 41.1, 60.0, 64.0, footpathTex, 3.0);
  addConcreteSlab(streetRoot, 41.1, 44.9, 60.0, 64.0, crossoverTex, 3.8); // Crossover #2 (Neighbour #2)
  addConcreteSlab(streetRoot, 44.9, 56.7, 60.0, 64.0, footpathTex, 3.0);
  addConcreteSlab(streetRoot, 56.7, 60.5, 60.0, 64.0, crossoverTex, 3.8); // Crossover #1 (Reversing Ute!)
  addConcreteSlab(streetRoot, 60.5, 72.7, 60.0, 64.0, footpathTex, 3.0);
  addConcreteSlab(streetRoot, 72.7, 76.5, 60.0, 64.0, crossoverTex, 3.8); // Crossover #0 (Home)
  addConcreteSlab(streetRoot, 76.5, 84.0, 60.0, 64.0, footpathTex, 3.0);

  // Oxford St South footpath West span
  addConcreteSlab(streetRoot, 2.1, 19.8, 60.0, 64.0, footpathTex, 3.0);
  // Corner Junction Plaza (Oxford × Pembroke) — single mitered square, zero overlap!
  addConcreteSlab(streetRoot, -2.1, 2.1, 60.0, 64.0, footpathTex, 4.2, 0xf7f4ee);
  // Pembroke Northbound footpath South span
  addConcreteSlab(streetRoot, -2.1, 2.1, 24.4, 60.0, footpathTex, 3.0);
  // Pembroke Northbound footpath North span
  addConcreteSlab(streetRoot, -2.1, 2.1, -19.9, 15.6, footpathTex, 3.0);
  // Corner Junction Plaza (Pembroke North × Pembroke East)
  addConcreteSlab(streetRoot, -2.1, 2.1, -24.1, -19.9, footpathTex, 4.2, 0xf7f4ee);
  // Pembroke Eastbound Jacaranda footpath
  addConcreteSlab(streetRoot, 2.1, 49.8, -24.1, -19.9, footpathTex, 3.0);
  // Corner Junction Plaza (Pembroke East × Epping Oval)
  addConcreteSlab(streetRoot, 49.8, 54.2, -24.1, -19.9, footpathTex, 4.4, 0xf7f4ee);
  // Epping Oval & Norfolk Rd East footpath (cleanly segmented at Norfolk School Crossing)
  addConcreteSlab(streetRoot, 49.8, 54.2, -133.0, -24.1, footpathTex, 3.0);
  addConcreteSlab(streetRoot, 49.8, 54.2, -139.0, -133.0, footpathTex, 3.0, 0xf6f3ec);
  addConcreteSlab(streetRoot, 49.8, 54.2, -145.0, -139.0, footpathTex, 3.0);
  // Epping Public School Courtyard Plaza (West side of Norfolk Rd)
  addConcreteSlab(streetRoot, 28.5, 38.6, -143.0, -129.0, footpathTex, 3.2, 0xf2e4cf);

  // 10. Segmented Road Kerbs with Clean Cutouts (intersections, crossings, footpaths, driveways)
  // Oxford St South kerb (flush outer edge at z = 59.76..60.0 — zero overlap with footpath!)
  for (const [x0, x1] of [
    [-38.0, -11.8],
    [2.1, 19.8],
    [28.2, 41.1],
    [44.9, 56.7],
    [60.5, 72.7],
    [76.5, 94.0],
  ]) {
    addKerbSegment(streetRoot, x0, x1, 60.0 - KERB_WIDTH, 60.0, kerbMat);
  }
  // Oxford St North kerb (z = 51.2..51.44) — cutouts at Pembroke footpath & both North driveways (38.5, 55.5)
  for (const [x0, x1] of [
    [-38.0, -11.8],
    [2.1, 36.7],
    [40.3, 53.7],
    [57.3, 94.0],
  ]) {
    addKerbSegment(streetRoot, x0, x1, 51.2, 51.2 + KERB_WIDTH, kerbMat);
  }
  // Oxford Side St kerbs (start cleanly past the pedestrian crossing ramps at z = 64.0)
  addKerbSegment(streetRoot, 19.8 - KERB_WIDTH / 2, 19.8 + KERB_WIDTH / 2, 64.0, 110.0, kerbMat);
  addKerbSegment(streetRoot, 28.2 - KERB_WIDTH / 2, 28.2 + KERB_WIDTH / 2, 64.0, 110.0, kerbMat);

  // Pembroke St NS kerbs (West x = -11.8, East x = -3.2)
  for (const [z0, z1] of [
    [60.0, 94.0],
    [24.4, 51.2],
    [-24.4, 15.6],
    [-66.0, -33.6],
  ]) {
    addKerbSegment(streetRoot, -11.8 - KERB_WIDTH / 2, -11.8 + KERB_WIDTH / 2, z0, z1, kerbMat);
    addKerbSegment(streetRoot, -3.2 - KERB_WIDTH / 2, -3.2 + KERB_WIDTH / 2, z0, z1, kerbMat);
  }

  // Pembroke Cross Rd kerbs (cutouts at Pembroke St NS & Zebra Crossing x = -2.0..2.0)
  for (const [x0, x1] of [
    [-42.0, -11.8],
    [-3.2, -2.0],
    [2.0, 34.0],
  ]) {
    addKerbSegment(streetRoot, x0, x1, 15.6 - KERB_WIDTH / 2, 15.6 + KERB_WIDTH / 2, kerbMat);
    addKerbSegment(streetRoot, x0, x1, 24.4 - KERB_WIDTH / 2, 24.4 + KERB_WIDTH / 2, kerbMat);
  }

  // Pembroke St EW kerbs (South kerb butts flush against Jacaranda footpath north edge z = -24.10)
  addKerbSegment(streetRoot, -42.0, -11.8, -24.1 - KERB_WIDTH, -24.1, kerbMat);
  addKerbSegment(streetRoot, -3.2, 92.0, -24.1 - KERB_WIDTH, -24.1, kerbMat);
  for (const [x0, x1] of [
    [-42.0, -11.8],
    [-3.2, 38.6],
    [49.4, 92.0],
  ]) {
    addKerbSegment(streetRoot, x0, x1, -33.6 - KERB_WIDTH / 2, -33.6 + KERB_WIDTH / 2, kerbMat);
  }

  // Norfolk Rd kerbs (cutouts at Norfolk School Crossing z = -139.0..-133.0)
  for (const [z0, z1] of [
    [-133.0, -33.6],
    [-180.0, -139.0],
  ]) {
    addKerbSegment(streetRoot, 38.6 - KERB_WIDTH / 2, 38.6 + KERB_WIDTH / 2, z0, z1, kerbMat);
    addKerbSegment(streetRoot, 49.4 - KERB_WIDTH / 2, 49.4 + KERB_WIDTH / 2, z0, z1, kerbMat);
  }

  // 11. Sloped Pedestrian Pram Ramps + Yellow Tactile TGSI Pads at ALL 6 Crossing Kerbs
  // (1) Oxford Side St East kerb ramp (slopes west into side street) + TGSI
  addSlopedRamp(streetRoot, 27.55, 28.2, 60.2, 63.8, '-x', Y_SLAB_TOP, Y_GUTTER + 0.002, rampConcreteMat);
  addTgsiPad(streetRoot, 28.3, 28.92, 60.35, 63.65, tgsiTex);

  // (2) Oxford Side St West kerb ramp (slopes east into side street) + TGSI
  addSlopedRamp(streetRoot, 19.8, 20.45, 60.2, 63.8, '+x', Y_SLAB_TOP, Y_GUTTER + 0.002, rampConcreteMat);
  addTgsiPad(streetRoot, 19.08, 19.7, 60.35, 63.65, tgsiTex);

  // (3) Pembroke Zebra Crossing South kerb ramp (slopes north onto zebra) + TGSI
  addSlopedRamp(streetRoot, -1.9, 1.9, 23.75, 24.4, '-z', Y_SLAB_TOP, Y_GUTTER + 0.002, rampConcreteMat);
  addTgsiPad(streetRoot, -1.8, 1.8, 24.5, 25.12, tgsiTex);

  // (4) Pembroke Zebra Crossing North kerb ramp (slopes south onto zebra) + TGSI
  addSlopedRamp(streetRoot, -1.9, 1.9, 15.6, 16.25, '+z', Y_SLAB_TOP, Y_GUTTER + 0.002, rampConcreteMat);
  addTgsiPad(streetRoot, -1.8, 1.8, 14.88, 15.5, tgsiTex);

  // (5) Norfolk Rd School Crossing East kerb ramp (slopes west onto crossing) + TGSI
  addSlopedRamp(streetRoot, 49.1, 49.8, -138.8, -133.2, '-x', Y_SLAB_TOP, Y_GUTTER + 0.002, rampConcreteMat);
  addTgsiPad(streetRoot, 49.9, 50.52, -138.6, -133.4, tgsiTex);

  // (6) Norfolk Rd School Crossing West kerb ramp (School Plaza edge, slopes east) + TGSI
  addSlopedRamp(streetRoot, 38.6, 39.25, -138.8, -133.2, '+x', Y_SLAB_TOP, Y_GUTTER + 0.002, rampConcreteMat);
  addTgsiPad(streetRoot, 37.88, 38.5, -138.6, -133.4, tgsiTex);

  // 12. Authentic Sydney Residential Driveways + Side Carports + Sloped Layback Kerb Aprons
  // South-side Oxford St houses: Home (74.6), Neighbour #1 Reversing Ute (58.6), Neighbour #2 (43.0)
  const southDriveways: Array<{ cx: number; halfW: number }> = [
    { cx: 74.6, halfW: 1.9 },
    { cx: 58.6, halfW: 1.9 },
    { cx: 43.0, halfW: 1.9 },
  ];
  for (const drv of southDriveways) {
    // Private concrete driveway slab (connects flush to footpath crossover at z = 64.0)
    addConcreteSlab(
      streetRoot,
      drv.cx - drv.halfW,
      drv.cx + drv.halfW,
      64.0,
      77.4,
      crossoverTex,
      3.8,
      0xf5f2ec
    );
    // Sloped council layback apron descending from crossover (z = 60.0) into Oxford St gutter (z = 59.35)
    addSlopedRamp(
      streetRoot,
      drv.cx - drv.halfW,
      drv.cx + drv.halfW,
      59.35,
      60.0,
      '-z',
      Y_SLAB_TOP,
      Y_GUTTER + 0.002,
      rampConcreteMat
    );
    // Federation side carport aligned cleanly next to the house
    addSideCarport(streetRoot, drv.cx, 77.2, true);
  }

  // North-side Oxford St houses (62, 43.5) and (45, 43.5): side driveways at x = 55.5 and x = 38.5
  const northDriveways: Array<{ cx: number; halfW: number }> = [
    { cx: 55.5, halfW: 1.8 },
    { cx: 38.5, halfW: 1.8 },
  ];
  for (const drv of northDriveways) {
    // Concrete driveway running from garage down to Oxford St North kerb (z = 51.2)
    addConcreteSlab(
      streetRoot,
      drv.cx - drv.halfW,
      drv.cx + drv.halfW,
      42.4,
      51.2,
      crossoverTex,
      3.6,
      0xf5f2ec
    );
    // Sloped council layback apron descending into Oxford St North gutter (z = 51.2..51.85)
    addSlopedRamp(
      streetRoot,
      drv.cx - drv.halfW,
      drv.cx + drv.halfW,
      51.2,
      51.85,
      '+z',
      Y_SLAB_TOP,
      Y_GUTTER + 0.002,
      rampConcreteMat
    );
    // Matching side carport on North side
    addSideCarport(streetRoot, drv.cx, 41.8, false);
  }

  // 13. Animated Red Reversing Ute parked on Neighbour #1's driveway (x = 58.6, z = 67.5)
  const { reversingCarGroup, reverseLightMats } = buildReversingUte(58.6, 67.5);
  streetRoot.add(reversingCarGroup);

  return {
    reverseLightMats,
    reversingCarGroup,
  };
}
