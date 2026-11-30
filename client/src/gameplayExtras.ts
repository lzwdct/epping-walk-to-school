import * as THREE from 'three';
import { clampToWalkable } from './mapData';
import type { Vec2 } from './types';

export type PowerUpKind = 'turbo' | 'magnet' | 'star-shield' | 'fountain';

export interface CollectibleItem {
  id: string;
  kind: 'star' | 'gem' | 'ring';
  pos: Vec2;
  origPos: Vec2;
  baseY: number;
  currentY: number;
  points: number;
  collected: boolean;
  isFountain?: boolean;
  vx?: number;
  vy?: number;
  vz?: number;
  mesh: THREE.Group;
}

export interface QuestionBlock {
  id: string;
  pos: Vec2;
  powerUp: PowerUpKind;
  used: boolean;
  bounceAge: number; // < 0.3 while animating bonk
  mesh: THREE.Mesh;
}

export interface SpringPad {
  id: string;
  pos: Vec2;
  dir: Vec2; // Unit direction along the aerial ring arc
  cooldown: number;
  bounceAge: number;
  group: THREE.Group;
  capGroup: THREE.Group;
}

export interface BoostPad {
  id: string;
  pos: Vec2;
  dir: Vec2; // Unit boost direction along footpath (NEVER into crossings!)
  cooldown: number;
  mesh: THREE.Mesh;
  tex: THREE.CanvasTexture;
}

export interface FootpathObstacle {
  id: string;
  kind: 'cone' | 'ball';
  pos: Vec2;
  hoppedAwarded: boolean;
  bumpCooldown: number;
  smashed: boolean;
  group: THREE.Group;
}

export interface RainPuddle {
  id: string;
  pos: Vec2;
  radius: number;
  cleanJumpAwarded: boolean;
  splashCooldown: number;
  group: THREE.Group;
  rippleRing: THREE.Mesh;
}

export interface PhotoSpotDef {
  id: 'metro-train' | 'jacaranda-arch' | 'epping-oval' | 'school-bus';
  label: string;
  pos: Vec2;
  markerPos: Vec2;
}

export interface PhotoSpotRuntime extends PhotoSpotDef {
  snapped: boolean;
  group: THREE.Group;
  badgeMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

export interface MagpieSwoopState {
  phase: 'idle' | 'warning' | 'recovering';
  cooldown: number;
  warningTimer: number;
  recoverTimer: number;
  targetPos: Vec2;
  startPos: THREE.Vector3;
  blocked: boolean;
  wasTaunted: boolean;
}

export interface StyleHoop {
  id: string;
  pos: Vec2;
  axis: 'EW' | 'NS';
  passed: boolean;
  flashAge: number;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
}

export interface SecretKoala {
  id: string;
  pos: Vec2;
  discovered: boolean;
  group: THREE.Group;
  waveArm: THREE.Object3D;
}

export interface ExtrasStepEvents {
  collectedItems: { kind: 'star' | 'gem' | 'ring'; basePoints: number; worldPos: THREE.Vector3 }[];
  blockBonked: { powerUp: PowerUpKind; worldPos: THREE.Vector3 } | null;
  springLaunched: { dirX: number; dirZ: number } | null;
  vortexLaunched: boolean;
  boostPadTriggered: { dirX: number; dirZ: number } | null;
  styleHoopPassed: boolean;
  bakeryRollGrabbed: boolean;
  soccerBallKicked: boolean;
  koalaDiscovered: { index: number; total: number; worldPos: THREE.Vector3 } | null;
  puddleSplash: boolean;
  cleanPuddleJump: boolean;
  obstacleHopped: boolean;
  obstacleBumped: { pushX: number; pushZ: number } | null;
  obstacleStarSmashed: boolean;
  magpieAlertStarted: boolean;
  magpieBlocked: boolean;
  magpieTauntBlocked: boolean;
  magpieStarShieldBlocked: boolean;
  magpieBonked: boolean;
  magpieWarningActive: boolean;
  nearbyPhotoSpot: PhotoSpotRuntime | null;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  isScatterStar?: boolean;
}

const PUDDLE_LOCATIONS: { id: string; x: number; z: number; radius: number }[] = [
  { id: 'puddle-oxford-1', x: 46.5, z: 62.0, radius: 1.45 },
  { id: 'puddle-oxford-2', x: 36.5, z: 62.0, radius: 1.45 },
  { id: 'puddle-pembroke-n', x: 0.0, z: 51.0, radius: 1.45 },
  { id: 'puddle-pembroke-e', x: 38.0, z: -22.0, radius: 1.45 },
  { id: 'puddle-oval', x: 52.0, z: -64.0, radius: 1.45 },
  { id: 'puddle-norfolk', x: 52.0, z: -98.0, radius: 1.45 }
];

// 30 Golden Safety Stars strictly inside WALK_CORRIDORS along Legs 1–4
const STAR_LOCATIONS: Vec2[] = [
  { x: 64.0, z: 62.0 },
  { x: 53.0, z: 62.0 },
  { x: 44.0, z: 62.0 },
  { x: 31.8, z: 62.0 },
  { x: 13.5, z: 62.0 },
  { x: 4.0, z: 62.0 },
  { x: 0.0, z: 59.0 },
  { x: 0.0, z: 48.2 },
  { x: 0.0, z: 31.5 },
  { x: 0.0, z: 28.5 },
  { x: 0.0, z: 11.5 },
  { x: 0.0, z: -7.5 },
  { x: 0.0, z: -17.5 },
  { x: 3.5, z: -22.0 },
  { x: 16.0, z: -22.0 },
  { x: 27.0, z: -22.0 },
  { x: 42.0, z: -22.0 },
  { x: 51.5, z: -22.0 },
  { x: 52.0, z: -28.0 },
  { x: 52.0, z: -43.8 },
  { x: 52.0, z: -50.0 },
  { x: 52.0, z: -60.0 },
  { x: 52.0, z: -69.0 },
  { x: 52.0, z: -80.0 },
  { x: 52.0, z: -88.0 },
  { x: 52.0, z: -101.5 },
  { x: 52.0, z: -111.5 },
  { x: 52.0, z: -128.5 },
  { x: 52.0, z: -134.5 },
  { x: 36.0, z: -136.0 }
];

// 7 Mario `?` Mystery Blocks floating at y = 2.55m across all 4 legs!
const QUESTION_BLOCKS: { id: string; x: number; z: number; powerUp: PowerUpKind }[] = [
  { id: 'qblock-1', x: 54.5, z: 62.0, powerUp: 'fountain' },
  { id: 'qblock-2', x: 15.5, z: 62.0, powerUp: 'magnet' },
  { id: 'qblock-3', x: 0.0, z: 46.5, powerUp: 'turbo' },
  { id: 'qblock-4', x: 0.0, z: 9.2, powerUp: 'star-shield' },
  { id: 'qblock-5', x: 14.0, z: -22.0, powerUp: 'magnet' },
  { id: 'qblock-6', x: 52.0, z: -31.5, powerUp: 'star-shield' },
  { id: 'qblock-7', x: 52.0, z: -91.5, powerUp: 'turbo' }
];

// 5 Sonic Spring Bounce Pads launching cleanly into 5 Aerial Golden Ring Arcs!
const SPRING_PADS: {
  id: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  ringCount: number;
}[] = [
  { id: 'spring-1', x: 42.4, z: 62.0, dirX: -1, dirZ: 0, ringCount: 5 },
  { id: 'spring-2', x: 0.0, z: 38.2, dirX: 0, dirZ: -1, ringCount: 5 },
  { id: 'spring-3', x: 6.2, z: -22.0, dirX: 1, dirZ: 0, ringCount: 5 },
  { id: 'spring-4', x: 52.0, z: -36.5, dirX: 0, dirZ: -1, ringCount: 6 },
  { id: 'spring-5', x: 52.0, z: -104.0, dirX: 0, dirZ: -1, ringCount: 6 }
];

// 5 Sonic Dash Boost Pads on safe footpath straightaways (NEVER pointing into crossings!)
const BOOST_PADS: {
  id: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}[] = [
  { id: 'boost-1', x: 50.8, z: 62.0, dirX: -1, dirZ: 0 },
  { id: 'boost-2', x: 0.0, z: 56.5, dirX: 0, dirZ: -1 },
  { id: 'boost-3', x: 0.0, z: -3.2, dirX: 0, dirZ: -1 },
  { id: 'boost-4', x: 29.8, z: -22.0, dirX: 1, dirZ: 0 },
  { id: 'boost-5', x: 52.0, z: -84.0, dirX: 0, dirZ: -1 }
];

// 4 Playful Footpath Obstacles (3 Park Cones + 1 Bouncing Ball) to hop cleanly over!
// (Epping Oval soccer ball at (52, -48) is an interactive Kick-Back Set-Piece!)
const OBSTACLE_LOCATIONS: {
  id: string;
  kind: 'cone' | 'ball';
  x: number;
  z: number;
}[] = [
  { id: 'obs-cone-1', kind: 'cone', x: 33.4, z: 62.0 },
  { id: 'obs-ball-1', kind: 'ball', x: 0.0, z: -12.5 },
  { id: 'obs-cone-2', kind: 'cone', x: 45.2, z: -22.0 },
  { id: 'obs-cone-3', kind: 'cone', x: 52.0, z: -113.5 }
];

// 3 Giant Spinning Rainbow Style Hoops (Sonic Giant Rings!)
const STYLE_HOOP_LOCATIONS: { id: string; x: number; z: number; axis: 'EW' | 'NS' }[] = [
  { id: 'hoop-oxford', x: 46.0, z: 62.0, axis: 'EW' },
  { id: 'hoop-pembroke', x: 0.0, z: 4.0, axis: 'NS' },
  { id: 'hoop-norfolk', x: 52.0, z: -98.0, axis: 'NS' }
];

// 3 Secret Hidden Golden Koalas perched beside the footpath
const SECRET_KOALA_LOCATIONS: { id: string; x: number; z: number; rotY: number }[] = [
  { id: 'koala-1', x: 42.0, z: 65.8, rotY: Math.PI },
  { id: 'koala-2', x: 28.0, z: -18.2, rotY: Math.PI },
  { id: 'koala-3', x: 56.2, z: -64.0, rotY: -Math.PI / 2 }
];

const BAKERY_ROLL_POS: Vec2 = { x: 16.0, z: 62.0 };
const PETAL_VORTEX_POS: Vec2 = { x: 12.0, z: -22.0 };
const KICK_BALL_START: Vec2 = { x: 52.0, z: -48.0 };

export const PHOTO_SPOTS: PhotoSpotDef[] = [
  {
    id: 'metro-train',
    label: '🚇 Sydney Metro M1',
    pos: { x: 0, z: 34 },
    markerPos: { x: -2.15, z: 34 }
  },
  {
    id: 'jacaranda-arch',
    label: '🌸 Blooming Jacaranda',
    pos: { x: 18, z: -22 },
    markerPos: { x: 18, z: -19.6 }
  },
  {
    id: 'epping-oval',
    label: '🏏 Epping Oval Pitch',
    pos: { x: 52, z: -56 },
    markerPos: { x: 54.45, z: -56 }
  },
  {
    id: 'school-bus',
    label: '🚌 NSW School Bus',
    pos: { x: 52, z: -124 },
    markerPos: { x: 54.45, z: -124 }
  }
];

function createQuestionBlockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, 240, 240);

    // 4 Mario block corner rivets
    ctx.fillStyle = '#78350f';
    for (const [rx, ry] of [
      [34, 34],
      [222, 34],
      [34, 222],
      [222, 222]
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bold white `?` with dark shadow
    ctx.font = '900 158px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#78350f';
    ctx.fillText('?', 135, 144);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('?', 128, 136);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function createSpentBlockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#78563a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#4a3321';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.fillStyle = '#3b2616';
    for (const [rx, ry] of [
      [20, 20],
      [108, 20],
      [20, 108],
      [108, 108]
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function createBoostChevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 240);

    // 3 glowing neon cyan/gold chevrons pointing +Y (mapped to forward direction!)
    const cols = ['#38bdf8', '#fde047', '#22d3ee'];
    for (let i = 0; i < 3; i += 1) {
      const y = 66 + i * 74;
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(48, y + 36);
      ctx.lineTo(128, y - 24);
      ctx.lineTo(208, y + 36);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

function createCameraBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(30, 44, 68, 44);
    ctx.fillRect(46, 34, 24, 14);
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(64, 66, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.arc(64, 66, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

export class GameplayExtrasManager {
  private readonly scene: THREE.Scene;
  public readonly collectibles: CollectibleItem[] = [];
  public readonly questionBlocks: QuestionBlock[] = [];
  public readonly springPads: SpringPad[] = [];
  public readonly boostPads: BoostPad[] = [];
  public readonly obstacles: FootpathObstacle[] = [];
  public readonly puddles: RainPuddle[] = [];
  public readonly photoSpots: PhotoSpotRuntime[] = [];
  public readonly styleHoops: StyleHoop[] = [];
  public readonly secretKoalas: SecretKoala[] = [];
  private readonly sparks: SparkParticle[] = [];

  // 4 Neighborhood Set-Pieces
  private bakeryRollGroup!: THREE.Group;
  private bakeryRollCollected = false;
  private petalVortexGroup!: THREE.Group;
  private petalVortexCooldown = 0;
  private kickBallGroup!: THREE.Group;
  private kickBallKicked = false;
  private kickBallVel = new THREE.Vector3();
  private koalasFoundCount = 0;

  private readonly qBlockActiveMat: THREE.MeshStandardMaterial;
  private readonly qBlockSpentMat: THREE.MeshStandardMaterial;
  private readonly starMat: THREE.MeshStandardMaterial;
  private readonly starCoreGeo = new THREE.OctahedronGeometry(0.32, 0);
  private readonly starSpikeGeo = new THREE.ConeGeometry(0.14, 0.36, 4);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.14, 0);

  // Magpie swoop warning target ring on the ground
  private readonly magpieTargetRing: THREE.Mesh;
  private readonly magpieTargetMat: THREE.MeshBasicMaterial;
  public readonly magpieSwoop: MagpieSwoopState = {
    phase: 'idle',
    cooldown: 2.8,
    warningTimer: 0,
    recoverTimer: 0,
    targetPos: { x: 52, z: -52 },
    startPos: new THREE.Vector3(58, 8.5, -52),
    blocked: false,
    wasTaunted: false
  };

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.qBlockActiveMat = new THREE.MeshStandardMaterial({
      map: createQuestionBlockTexture(),
      emissive: '#f59e0b',
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.15
    });
    this.qBlockSpentMat = new THREE.MeshStandardMaterial({
      map: createSpentBlockTexture(),
      roughness: 0.85,
      metalness: 0.05
    });
    this.starMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.62,
      roughness: 0.2,
      metalness: 0.45
    });

    this.buildPuddles();
    this.buildCollectibles();
    this.buildQuestionBlocks();
    this.buildSpringPadsAndRingArcs();
    this.buildBoostPads();
    this.buildObstacles();
    this.buildPhotoSpots();
    this.buildStyleHoops();
    this.buildBakeryRoll();
    this.buildPetalVortex();
    this.buildKickSoccerBall();
    this.buildSecretKoalas();

    const ringGeo = new THREE.RingGeometry(0.9, 1.55, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.magpieTargetMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.magpieTargetRing = new THREE.Mesh(ringGeo, this.magpieTargetMat);
    this.magpieTargetRing.position.y = 0.12;
    this.magpieTargetRing.visible = false;
    this.scene.add(this.magpieTargetRing);
  }

  private createStarMesh(): THREE.Group {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(this.starCoreGeo, this.starMat);
    core.scale.set(1, 1.15, 0.52);
    core.castShadow = true;
    grp.add(core);
    for (let k = 0; k < 4; k += 1) {
      const spike = new THREE.Mesh(this.starSpikeGeo, this.starMat);
      const angle = (k * Math.PI) / 2;
      spike.position.set(Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0);
      spike.rotation.z = angle - Math.PI / 2;
      grp.add(spike);
    }
    return grp;
  }

  private buildPuddles(): void {
    const puddleMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.25,
      roughness: 0.08,
      metalness: 0.35,
      transparent: true,
      opacity: 0.82
    });

    for (const def of PUDDLE_LOCATIONS) {
      const group = new THREE.Group();
      group.position.set(def.x, 0.075, def.z);

      const disc = new THREE.Mesh(new THREE.CircleGeometry(def.radius, 24), puddleMat);
      disc.rotation.x = -Math.PI / 2;
      disc.receiveShadow = true;
      group.add(disc);

      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(def.radius * 0.65, 20),
        new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.42 })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.004;
      group.add(inner);

      const rippleMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
      });
      const rippleRing = new THREE.Mesh(
        new THREE.RingGeometry(def.radius * 0.45, def.radius * 0.56, 24),
        rippleMat
      );
      rippleRing.rotation.x = -Math.PI / 2;
      rippleRing.position.y = 0.008;
      group.add(rippleRing);

      this.scene.add(group);
      this.puddles.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        radius: def.radius,
        cleanJumpAwarded: false,
        splashCooldown: 0,
        group,
        rippleRing
      });
    }
  }

  private buildCollectibles(): void {
    STAR_LOCATIONS.forEach((loc, idx) => {
      const grp = this.createStarMesh();
      grp.position.set(loc.x, 0.95, loc.z);
      this.scene.add(grp);
      this.collectibles.push({
        id: `star-${idx + 1}`,
        kind: 'star',
        pos: { x: loc.x, z: loc.z },
        origPos: { x: loc.x, z: loc.z },
        baseY: 0.95,
        currentY: 0.95,
        points: 50,
        collected: false,
        mesh: grp
      });
    });

    const gemMat = new THREE.MeshStandardMaterial({
      color: '#c084fc',
      emissive: '#9333ea',
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.55
    });
    const gemHaloMat = new THREE.MeshBasicMaterial({
      color: '#e9d5ff',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide
    });
    const gemGeo = new THREE.OctahedronGeometry(0.42, 0);
    const haloGeo = new THREE.TorusGeometry(0.55, 0.045, 8, 20);

    PUDDLE_LOCATIONS.forEach((p, idx) => {
      const grp = new THREE.Group();
      grp.position.set(p.x, 1.85, p.z);

      const gem = new THREE.Mesh(gemGeo, gemMat);
      gem.scale.set(0.85, 1.32, 0.85);
      gem.castShadow = true;
      grp.add(gem);

      const halo = new THREE.Mesh(haloGeo, gemHaloMat);
      halo.rotation.x = Math.PI / 3;
      grp.add(halo);

      this.scene.add(grp);
      this.collectibles.push({
        id: `gem-${idx + 1}`,
        kind: 'gem',
        pos: { x: p.x, z: p.z },
        origPos: { x: p.x, z: p.z },
        baseY: 1.85,
        currentY: 1.85,
        points: 120,
        collected: false,
        mesh: grp
      });
    });
  }

  private buildQuestionBlocks(): void {
    const geo = new THREE.BoxGeometry(1.05, 1.05, 1.05);
    for (const def of QUESTION_BLOCKS) {
      const mesh = new THREE.Mesh(geo, this.qBlockActiveMat);
      mesh.position.set(def.x, 2.55, def.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.questionBlocks.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        powerUp: def.powerUp,
        used: false,
        bounceAge: 99,
        mesh
      });
    }
  }

  private buildSpringPadsAndRingArcs(): void {
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.4,
      metalness: 0.6
    });
    const coilMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.25,
      metalness: 0.8
    });
    const capRedMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#b91c1c',
      emissiveIntensity: 0.35,
      roughness: 0.3
    });
    const capYellowMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#eab308',
      emissiveIntensity: 0.55,
      roughness: 0.25
    });
    const sonicRingMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.72,
      roughness: 0.16,
      metalness: 0.75
    });
    const sonicRingGeo = new THREE.TorusGeometry(0.42, 0.1, 10, 22);

    for (const def of SPRING_PADS) {
      const group = new THREE.Group();
      group.position.set(def.x, 0.08, def.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.84, 0.12, 18), baseMat);
      base.position.y = 0.06;
      base.receiveShadow = true;
      group.add(base);

      // Spring coil rings
      for (let i = 0; i < 3; i += 1) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 16), coilMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.y = 0.14 + i * 0.09;
        group.add(coil);
      }

      const capGroup = new THREE.Group();
      capGroup.position.y = 0.36;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.76, 0.16, 20), capRedMat);
      cap.castShadow = true;
      capGroup.add(cap);

      const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.18, 5), capYellowMat);
      emblem.position.y = 0.015;
      capGroup.add(emblem);
      group.add(capGroup);

      this.scene.add(group);
      this.springPads.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        dir: { x: def.dirX, z: def.dirZ },
        cooldown: 0,
        bounceAge: 99,
        group,
        capGroup
      });

      // Parabolic aerial arc of spinning Golden Sonic Rings!
      for (let r = 0; r < def.ringCount; r += 1) {
        const frac = (r + 1) / (def.ringCount + 1);
        const distAhead = 1.2 + r * 0.92;
        const rx = def.x + def.dirX * distAhead;
        const rz = def.z + def.dirZ * distAhead;
        const ry = 1.65 + Math.sin(frac * Math.PI) * 1.85;

        const rGroup = new THREE.Group();
        rGroup.position.set(rx, ry, rz);
        const torus = new THREE.Mesh(sonicRingGeo, sonicRingMat);
        torus.castShadow = true;
        rGroup.add(torus);
        this.scene.add(rGroup);

        this.collectibles.push({
          id: `${def.id}-ring-${r + 1}`,
          kind: 'ring',
          pos: { x: rx, z: rz },
          origPos: { x: rx, z: rz },
          baseY: ry,
          currentY: ry,
          points: 60,
          collected: false,
          mesh: rGroup
        });
      }
    }
  }

  private buildBoostPads(): void {
    const geo = new THREE.PlaneGeometry(1.75, 2.7);
    geo.rotateX(-Math.PI / 2);

    for (const def of BOOST_PADS) {
      const tex = createBoostChevronTexture();
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.94
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(def.x, 0.088, def.z);
      // Plane UV +Y points along -Z when unrotated -> rotateY aligns with (dirX, dirZ)
      mesh.rotation.y = Math.atan2(-def.dirX, -def.dirZ);
      this.scene.add(mesh);

      this.boostPads.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        dir: { x: def.dirX, z: def.dirZ },
        cooldown: 0,
        mesh,
        tex
      });
    }
  }

  private buildObstacles(): void {
    const coneOrange = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 });
    const coneWhite = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
    const ballWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    const ballBlack = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45 });

    for (const def of OBSTACLE_LOCATIONS) {
      const group = new THREE.Group();
      group.position.set(def.x, 0.08, def.z);

      if (def.kind === 'cone') {
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.66), coneOrange);
        base.position.y = 0.04;
        base.castShadow = true;
        group.add(base);

        const body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.78, 12), coneOrange);
        body.position.y = 0.44;
        body.castShadow = true;
        group.add(body);

        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.19, 0.18, 12),
          coneWhite
        );
        stripe.position.y = 0.48;
        group.add(stripe);
      } else {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), ballWhite);
        sphere.position.y = 0.36;
        sphere.castShadow = true;
        group.add(sphere);

        const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.045, 6, 14), ballBlack);
        band1.position.y = 0.36;
        group.add(band1);
        const band2 = band1.clone();
        band2.rotation.y = Math.PI / 2;
        group.add(band2);
      }

      this.scene.add(group);
      this.obstacles.push({
        id: def.id,
        kind: def.kind,
        pos: { x: def.x, z: def.z },
        hoppedAwarded: false,
        bumpCooldown: 0,
        smashed: false,
        group
      });
    }
  }

  private buildPhotoSpots(): void {
    const badgeTex = createCameraBadgeTexture();
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      roughness: 0.3
    });

    for (const def of PHOTO_SPOTS) {
      const group = new THREE.Group();
      group.position.set(def.markerPos.x, 0, def.markerPos.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide
      });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.86, 24), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.1;
      group.add(ringMesh);

      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 10), poleMat);
      beam.position.y = 0.85;
      group.add(beam);

      const badgeMat = new THREE.MeshBasicMaterial({
        map: badgeTex,
        transparent: true,
        side: THREE.DoubleSide
      });
      const badgeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), badgeMat);
      badgeMesh.position.y = 2.15;
      group.add(badgeMesh);

      this.scene.add(group);
      this.photoSpots.push({
        ...def,
        snapped: false,
        group,
        badgeMesh,
        ringMesh
      });
    }
  }

  private buildStyleHoops(): void {
    const torusGeo = new THREE.TorusGeometry(1.45, 0.14, 14, 36);
    for (const def of STYLE_HOOP_LOCATIONS) {
      const group = new THREE.Group();
      group.position.set(def.x, 2.05, def.z);
      // Orient hoop perpendicular to walking path so player jumps cleanly THROUGH it!
      if (def.axis === 'EW') {
        group.rotation.y = Math.PI / 2;
      }

      const ringMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#ec4899',
        emissiveIntensity: 0.72,
        roughness: 0.18,
        metalness: 0.65
      });
      const ringMesh = new THREE.Mesh(torusGeo, ringMat);
      ringMesh.castShadow = true;
      group.add(ringMesh);

      this.scene.add(group);
      this.styleHoops.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        axis: def.axis,
        passed: false,
        flashAge: 99,
        group,
        ringMesh,
        ringMat
      });
    }
  }

  private buildBakeryRoll(): void {
    const grp = new THREE.Group();
    grp.position.set(BAKERY_ROLL_POS.x, 1.15, BAKERY_ROLL_POS.z);

    const pastryMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      emissive: '#b45309',
      emissiveIntensity: 0.35,
      roughness: 0.45
    });
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.78, 14), pastryMat);
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    grp.add(roll);

    // Golden crispy pastry score lines + warm aura ring
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.35 });
    for (const sx of [-0.2, 0, 0.2]) {
      const score = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.5), stripeMat);
      score.position.x = sx;
      score.rotation.y = 0.35;
      grp.add(score);
    }

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.04, 8, 22),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.7 })
    );
    halo.rotation.x = Math.PI / 2.4;
    grp.add(halo);

    this.bakeryRollGroup = grp;
    this.scene.add(grp);
  }

  private buildPetalVortex(): void {
    const grp = new THREE.Group();
    grp.position.set(PETAL_VORTEX_POS.x, 0.09, PETAL_VORTEX_POS.z);

    const ringColors = ['#a855f7', '#c084fc', '#e879f9'];
    ringColors.forEach((hex, idx) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.15 - idx * 0.28, 0.075, 8, 24),
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.82 - idx * 0.12
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.06 + idx * 0.32;
      grp.add(ring);
    });

    this.petalVortexGroup = grp;
    this.scene.add(grp);

    // 4 secret floating stars directly above the Jacaranda Petal Vortex!
    const offsets: [number, number, number][] = [
      [0, 3.2, 0],
      [-0.85, 2.85, 0],
      [0.85, 2.85, 0],
      [0, 3.75, 0]
    ];
    offsets.forEach(([ox, oy, oz], idx) => {
      const starMesh = this.createStarMesh();
      const sx = PETAL_VORTEX_POS.x + ox;
      const sz = PETAL_VORTEX_POS.z + oz;
      starMesh.position.set(sx, oy, sz);
      this.scene.add(starMesh);
      this.collectibles.push({
        id: `vortex-star-${idx + 1}`,
        kind: 'star',
        pos: { x: sx, z: sz },
        origPos: { x: sx, z: sz },
        baseY: oy,
        currentY: oy,
        points: 75,
        collected: false,
        mesh: starMesh
      });
    });
  }

  private buildKickSoccerBall(): void {
    const grp = new THREE.Group();
    grp.position.set(KICK_BALL_START.x, 0.42, KICK_BALL_START.z);

    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 });
    const glow = new THREE.MeshBasicMaterial({
      color: '#4ade80',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide
    });

    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 14), white);
    ball.castShadow = true;
    grp.add(ball);

    const b1 = new THREE.Mesh(new THREE.TorusGeometry(0.395, 0.055, 6, 16), black);
    grp.add(b1);
    const b2 = b1.clone();
    b2.rotation.y = Math.PI / 2;
    grp.add(b2);
    const b3 = b1.clone();
    b3.rotation.x = Math.PI / 2;
    grp.add(b3);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 20), glow);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.32;
    grp.add(ring);

    this.kickBallGroup = grp;
    this.scene.add(grp);
  }

  private buildSecretKoalas(): void {
    const goldFur = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.45
    });
    const cream = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 });

    for (const def of SECRET_KOALA_LOCATIONS) {
      const group = new THREE.Group();
      group.position.set(def.x, 0.15, def.z);
      group.rotation.y = def.rotY;

      // Pedestal stump
      const stump = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.5, 0.55, 10),
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 })
      );
      stump.position.y = 0.27;
      stump.castShadow = true;
      group.add(stump);

      const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), goldFur);
      torso.scale.set(1, 1.15, 0.92);
      torso.position.y = 0.85;
      torso.castShadow = true;
      group.add(torso);

      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), cream);
      belly.position.set(0, 0.83, 0.15);
      group.add(belly);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), goldFur);
      head.position.set(0, 1.24, 0.06);
      head.castShadow = true;
      group.add(head);

      for (const ex of [-0.28, 0.28]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), goldFur);
        ear.scale.set(1, 1, 0.55);
        ear.position.set(ex, 1.34, 0.02);
        group.add(ear);
      }

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), dark);
      nose.scale.set(0.8, 1.25, 0.75);
      nose.position.set(0, 1.22, 0.32);
      group.add(nose);

      // Cute waving arm
      const waveArm = new THREE.Group();
      waveArm.position.set(0.32, 1.0, 0.08);
      const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 8), goldFur);
      armMesh.position.y = 0.14;
      waveArm.add(armMesh);
      group.add(waveArm);

      this.scene.add(group);
      this.secretKoalas.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        discovered: false,
        group,
        waveArm
      });
    }
  }

  public spawnStarFountain(origin: Vec2): void {
    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 2.0 + Math.random() * 1.4;
      const target = clampToWalkable(
        origin.x + Math.cos(ang) * dist,
        origin.z + Math.sin(ang) * dist
      );
      const grp = this.createStarMesh();
      grp.position.set(origin.x, 2.7, origin.z);
      this.scene.add(grp);

      this.collectibles.push({
        id: `fountain-${Date.now()}-${i}`,
        kind: 'star',
        pos: { x: origin.x, z: origin.z },
        origPos: { x: target.x, z: target.z },
        baseY: 0.95,
        currentY: 2.7,
        points: 60,
        collected: false,
        isFountain: true,
        vx: (target.x - origin.x) * 1.8,
        vy: 5.2 + Math.random() * 1.4,
        vz: (target.z - origin.z) * 1.8,
        mesh: grp
      });
    }
  }

  public spawnScatterStars(origin: Vec2): void {
    for (let i = 0; i < 3; i += 1) {
      const ang = (i / 3) * Math.PI * 2 + Math.random() * 0.5;
      const mat = new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(this.starCoreGeo, mat);
      mesh.scale.setScalar(0.85);
      mesh.position.set(origin.x, 1.2, origin.z);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: Math.cos(ang) * 3.8,
        vy: 5.5 + Math.random() * 1.5,
        vz: Math.sin(ang) * 3.8,
        age: 0,
        maxAge: 0.95,
        isScatterStar: true
      });
    }
  }

  public resetForFreshRun(): void {
    // Remove dynamic fountain stars & restore fixed collectibles
    for (let i = this.collectibles.length - 1; i >= 0; i -= 1) {
      const c = this.collectibles[i];
      if (c.isFountain) {
        this.scene.remove(c.mesh);
        this.collectibles.splice(i, 1);
      } else {
        c.collected = false;
        c.pos.x = c.origPos.x;
        c.pos.z = c.origPos.z;
        c.currentY = c.baseY;
        c.mesh.position.set(c.origPos.x, c.baseY, c.origPos.z);
        c.mesh.visible = true;
      }
    }

    for (const qb of this.questionBlocks) {
      qb.used = false;
      qb.bounceAge = 99;
      qb.mesh.material = this.qBlockActiveMat;
      qb.mesh.position.y = 2.55;
    }

    for (const sp of this.springPads) {
      sp.cooldown = 0;
      sp.bounceAge = 99;
      sp.capGroup.position.y = 0.36;
    }

    for (const bp of this.boostPads) {
      bp.cooldown = 0;
    }

    for (const obs of this.obstacles) {
      obs.hoppedAwarded = false;
      obs.bumpCooldown = 0;
      obs.smashed = false;
      obs.group.visible = true;
    }

    for (const p of this.puddles) {
      p.cleanJumpAwarded = false;
      p.splashCooldown = 0;
    }

    for (const spot of this.photoSpots) {
      spot.snapped = false;
      spot.group.visible = true;
    }

    for (const hoop of this.styleHoops) {
      hoop.passed = false;
      hoop.flashAge = 99;
      hoop.group.visible = true;
      hoop.group.scale.setScalar(1);
    }

    this.bakeryRollCollected = false;
    this.bakeryRollGroup.visible = true;
    this.petalVortexCooldown = 0;

    this.kickBallKicked = false;
    this.kickBallVel.set(0, 0, 0);
    this.kickBallGroup.position.set(KICK_BALL_START.x, 0.42, KICK_BALL_START.z);
    this.kickBallGroup.rotation.set(0, 0, 0);

    this.koalasFoundCount = 0;
    for (const k of this.secretKoalas) {
      k.discovered = false;
      k.group.scale.setScalar(1);
    }

    this.resetMagpieSwoop();
  }

  public resetMagpieSwoop(): void {
    this.magpieSwoop.phase = 'idle';
    this.magpieSwoop.cooldown = 2.8;
    this.magpieSwoop.warningTimer = 0;
    this.magpieSwoop.recoverTimer = 0;
    this.magpieSwoop.blocked = false;
    this.magpieSwoop.wasTaunted = false;
    this.magpieTargetRing.visible = false;
    this.magpieTargetMat.opacity = 0;
  }

  public triggerTauntedSwoop(playerPos: Vec2, magpieGroup: THREE.Group): boolean {
    const sw = this.magpieSwoop;
    if (sw.phase !== 'idle') return false;
    sw.phase = 'warning';
    sw.warningTimer = 1.5;
    sw.blocked = false;
    sw.wasTaunted = true;
    sw.targetPos = { ...playerPos };
    sw.startPos.set(
      playerPos.x + (Math.random() > 0.5 ? 7.5 : -7.5),
      8.5,
      playerPos.z - 5.5
    );
    magpieGroup.position.copy(sw.startPos);
    return true;
  }

  public spawnBurst(pos: THREE.Vector3, colorHex: string, count = 14, speed = 4.2): void {
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const horiz = (0.4 + Math.random() * 0.85) * speed;
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: Math.cos(ang) * horiz,
        vy: 2.2 + Math.random() * speed * 0.95,
        vz: Math.sin(ang) * horiz,
        age: 0,
        maxAge: 0.45 + Math.random() * 0.3
      });
    }
  }

  public snapPhotoSpot(spotId: PhotoSpotDef['id']): PhotoSpotRuntime | null {
    const spot = this.photoSpots.find((s) => s.id === spotId && !s.snapped);
    if (!spot) return null;
    spot.snapped = true;
    spot.group.visible = false;
    this.spawnBurst(
      new THREE.Vector3(spot.markerPos.x, 1.9, spot.markerPos.z),
      '#38bdf8',
      18,
      4.6
    );
    return spot;
  }

  public update(params: {
    dt: number;
    elapsedSec: number;
    playerPos: Vec2;
    jumpHeight: number;
    shieldActive: boolean;
    starShieldActive: boolean;
    magnetActive: boolean;
    superFeverActive: boolean;
    invulnActive: boolean;
    walkingPhase: boolean;
    cameraPosition: THREE.Vector3;
    magpieGroup: THREE.Group;
  }): ExtrasStepEvents {
    const {
      dt,
      elapsedSec,
      playerPos,
      jumpHeight,
      shieldActive,
      starShieldActive,
      magnetActive,
      superFeverActive,
      invulnActive,
      walkingPhase,
      cameraPosition,
      magpieGroup
    } = params;

    const events: ExtrasStepEvents = {
      collectedItems: [],
      blockBonked: null,
      springLaunched: null,
      vortexLaunched: false,
      boostPadTriggered: null,
      styleHoopPassed: false,
      bakeryRollGrabbed: false,
      soccerBallKicked: false,
      koalaDiscovered: null,
      puddleSplash: false,
      cleanPuddleJump: false,
      obstacleHopped: false,
      obstacleBumped: null,
      obstacleStarSmashed: false,
      magpieAlertStarted: false,
      magpieBlocked: false,
      magpieTauntBlocked: false,
      magpieStarShieldBlocked: false,
      magpieBonked: false,
      magpieWarningActive: false,
      nearbyPhotoSpot: null
    };

    const effectiveMagnetRange = superFeverActive ? 8.2 : magnetActive ? 7.5 : 0;
    const effectiveStarShield = starShieldActive || superFeverActive;
    const playerCenterY = jumpHeight + 0.95;

    // 1. Collectibles (Stars, Gems, Sonic Rings & Fountain Stars) + Star Magnet pull!
    for (const c of this.collectibles) {
      if (c.collected) continue;

      if (c.isFountain && c.vy !== undefined && c.vx !== undefined && c.vz !== undefined) {
        c.pos.x += c.vx * dt;
        c.pos.z += c.vz * dt;
        const clamped = clampToWalkable(c.pos.x, c.pos.z);
        c.pos.x = clamped.x;
        c.pos.z = clamped.z;
        c.currentY += c.vy * dt;
        c.vy -= 14.5 * dt;
        if (c.currentY <= c.baseY) {
          c.currentY = c.baseY;
          c.vx *= 0.45;
          c.vz *= 0.45;
          c.vy = Math.abs(c.vy) > 1.8 ? Math.abs(c.vy) * 0.45 : 0;
        }
        c.mesh.position.set(c.pos.x, c.currentY, c.pos.z);
      } else {
        c.mesh.position.y = c.baseY + Math.sin(elapsedSec * 3.6 + c.pos.z * 0.4) * 0.14;
      }

      // Star Magnet / Super Fever smooth pull within 7.5m..8.2m!
      if (walkingPhase && effectiveMagnetRange > 0) {
        const dx = playerPos.x - c.pos.x;
        const dz = playerPos.z - c.pos.z;
        const dist2D = Math.hypot(dx, dz);
        if (dist2D < effectiveMagnetRange && dist2D > 0.05) {
          const pull = Math.min(dist2D, 16.5 * dt);
          c.pos.x += (dx / dist2D) * pull;
          c.pos.z += (dz / dist2D) * pull;
          c.currentY += (playerCenterY - c.mesh.position.y) * Math.min(1, dt * 11);
          c.mesh.position.set(c.pos.x, c.currentY, c.pos.z);
        }
      }

      c.mesh.rotation.y =
        elapsedSec * (c.kind === 'ring' ? 3.8 : c.kind === 'gem' ? 2.8 : 2.2) + c.pos.x;

      if (walkingPhase) {
        const dist2D = Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z);
        const yDiff = Math.abs(playerCenterY - c.mesh.position.y);
        const pickupRadius = c.kind === 'ring' ? 1.38 : c.kind === 'gem' ? 1.25 : 1.18;
        const maxYDiff = c.kind === 'ring' ? 1.3 : c.kind === 'gem' ? 1.0 : 1.15;
        if (dist2D <= pickupRadius && yDiff <= maxYDiff) {
          c.collected = true;
          c.mesh.visible = false;
          const burstPos = c.mesh.position.clone();
          this.spawnBurst(
            burstPos,
            c.kind === 'gem' ? '#c084fc' : c.kind === 'ring' ? '#fef08a' : '#facc15',
            c.kind === 'gem' ? 18 : 11
          );
          events.collectedItems.push({
            kind: c.kind,
            basePoints: c.points,
            worldPos: burstPos
          });
        }
      }
    }

    // 2. Mario `?` Mystery Blocks (jump underneath to bonk!)
    for (const qb of this.questionBlocks) {
      if (qb.bounceAge < 0.28) {
        qb.bounceAge += dt;
        const t = Math.min(1, qb.bounceAge / 0.28);
        qb.mesh.position.y = 2.55 + Math.sin(t * Math.PI) * 0.58;
      } else if (!qb.used) {
        qb.mesh.position.y = 2.55 + Math.sin(elapsedSec * 3.4 + qb.pos.x) * 0.1;
        qb.mesh.rotation.y = Math.sin(elapsedSec * 1.4 + qb.pos.z) * 0.14;
      } else {
        qb.mesh.position.y = 2.55;
        qb.mesh.rotation.y = 0;
      }

      if (walkingPhase && !qb.used && !events.blockBonked) {
        const dist2D = Math.hypot(playerPos.x - qb.pos.x, playerPos.z - qb.pos.z);
        if (dist2D < 1.35 && jumpHeight >= 0.75) {
          qb.used = true;
          qb.bounceAge = 0;
          qb.mesh.material = this.qBlockSpentMat;
          const burstPos = new THREE.Vector3(qb.pos.x, 3.05, qb.pos.z);
          this.spawnBurst(burstPos, '#fde047', 22, 5.2);
          if (qb.powerUp === 'fountain') {
            this.spawnStarFountain(qb.pos);
          }
          events.blockBonked = { powerUp: qb.powerUp, worldPos: burstPos };
        }
      }
    }

    // 3. Sonic Spring Bounce Pads!
    for (const sp of this.springPads) {
      if (sp.cooldown > 0) sp.cooldown = Math.max(0, sp.cooldown - dt);
      if (sp.bounceAge < 0.36) {
        sp.bounceAge += dt;
        const t = Math.min(1, sp.bounceAge / 0.36);
        sp.capGroup.position.y = 0.36 + Math.sin(t * Math.PI) * 0.65;
      } else {
        sp.capGroup.position.y = 0.36 + Math.sin(elapsedSec * 4.5 + sp.pos.x) * 0.03;
      }

      if (walkingPhase && sp.cooldown <= 0 && !events.springLaunched) {
        const dist = Math.hypot(playerPos.x - sp.pos.x, playerPos.z - sp.pos.z);
        if (dist < 1.08 && jumpHeight < 0.45) {
          sp.cooldown = 0.9;
          sp.bounceAge = 0;
          this.spawnBurst(new THREE.Vector3(sp.pos.x, 0.55, sp.pos.z), '#facc15', 16, 4.5);
          events.springLaunched = { dirX: sp.dir.x, dirZ: sp.dir.z };
        }
      }
    }

    // 4. Sonic Dash Boost Pads!
    for (const bp of this.boostPads) {
      if (bp.cooldown > 0) bp.cooldown = Math.max(0, bp.cooldown - dt);
      // Scroll neon chevrons smoothly forward!
      bp.tex.offset.y = -(elapsedSec * 1.8) % 1;

      if (walkingPhase && bp.cooldown <= 0 && !events.boostPadTriggered) {
        const dist = Math.hypot(playerPos.x - bp.pos.x, playerPos.z - bp.pos.z);
        if (dist < 1.25 && jumpHeight < 0.45) {
          bp.cooldown = 1.6;
          this.spawnBurst(new THREE.Vector3(bp.pos.x, 0.4, bp.pos.z), '#38bdf8', 18, 5.0);
          events.boostPadTriggered = { dirX: bp.dir.x, dirZ: bp.dir.z };
        }
      }
    }

    // 5. Playful Mid-Route Obstacles (Cones & Bouncing Soccer Balls)
    for (const obs of this.obstacles) {
      if (obs.smashed) continue;
      if (obs.bumpCooldown > 0) obs.bumpCooldown = Math.max(0, obs.bumpCooldown - dt);

      if (obs.kind === 'ball') {
        obs.group.position.y = 0.08 + Math.abs(Math.sin(elapsedSec * 4.2 + obs.pos.x)) * 0.36;
        obs.group.rotation.x = elapsedSec * 3.2;
      }

      if (walkingPhase) {
        const dist = Math.hypot(playerPos.x - obs.pos.x, playerPos.z - obs.pos.z);
        if (dist < 0.95 && jumpHeight >= 0.45) {
          if (!obs.hoppedAwarded) {
            obs.hoppedAwarded = true;
            events.obstacleHopped = true;
            this.spawnBurst(
              new THREE.Vector3(obs.pos.x, 1.1, obs.pos.z),
              '#4ade80',
              12,
              3.6
            );
          }
        } else if (dist < 0.72 && jumpHeight < 0.45 && obs.bumpCooldown <= 0) {
          obs.bumpCooldown = 1.5;
          if (effectiveStarShield) {
            obs.smashed = true;
            obs.group.visible = false;
            events.obstacleStarSmashed = true;
            this.spawnBurst(
              new THREE.Vector3(obs.pos.x, 0.65, obs.pos.z),
              '#fde047',
              22,
              5.4
            );
          } else {
            const dx = playerPos.x - obs.pos.x;
            const dz = playerPos.z - obs.pos.z;
            const len = Math.max(0.01, Math.hypot(dx, dz));
            this.spawnScatterStars(playerPos);
            events.obstacleBumped = { pushX: dx / len, pushZ: dz / len };
          }
        }
      }
    }

    // 5.5 Giant Spinning Rainbow Style Hoops (3 Sonic Giant Rings!)
    for (const hoop of this.styleHoops) {
      if (hoop.flashAge < 0.5) {
        hoop.flashAge += dt;
        const t = hoop.flashAge / 0.5;
        hoop.group.scale.setScalar(1 + t * 1.15);
        hoop.ringMat.emissiveIntensity = 2.0 * (1 - t);
        if (hoop.flashAge >= 0.5) {
          hoop.group.visible = false;
        }
        continue;
      }
      if (hoop.passed) continue;

      const hue = (elapsedSec * 0.45 + hoop.pos.x * 0.05) % 1;
      hoop.ringMat.color.setHSL(hue, 0.95, 0.6);
      hoop.ringMat.emissive.setHSL((hue + 0.15) % 1, 0.95, 0.5);
      hoop.ringMesh.rotation.z = elapsedSec * 2.4;

      if (walkingPhase && !events.styleHoopPassed) {
        const dist2D = Math.hypot(playerPos.x - hoop.pos.x, playerPos.z - hoop.pos.z);
        if (dist2D < 1.35 && jumpHeight >= 0.45) {
          hoop.passed = true;
          hoop.flashAge = 0;
          events.styleHoopPassed = true;
          this.spawnBurst(new THREE.Vector3(hoop.pos.x, 2.05, hoop.pos.z), '#f472b6', 20, 5.5);
          this.spawnBurst(new THREE.Vector3(hoop.pos.x, 2.05, hoop.pos.z), '#38bdf8', 16, 4.8);
        }
      }
    }

    // 5.6 Leg 1 Set-Piece: Golden Epping Bakery Sausage Roll!
    if (!this.bakeryRollCollected) {
      this.bakeryRollGroup.rotation.y = elapsedSec * 2.4;
      this.bakeryRollGroup.position.y = 1.15 + Math.sin(elapsedSec * 3.8) * 0.14;
      if (walkingPhase) {
        const d = Math.hypot(playerPos.x - BAKERY_ROLL_POS.x, playerPos.z - BAKERY_ROLL_POS.z);
        if (d < 1.35) {
          this.bakeryRollCollected = true;
          this.bakeryRollGroup.visible = false;
          events.bakeryRollGrabbed = true;
          this.spawnBurst(
            new THREE.Vector3(BAKERY_ROLL_POS.x, 1.25, BAKERY_ROLL_POS.z),
            '#fbbf24',
            22,
            5.0
          );
        }
      }
    }

    // 5.7 Leg 2 Set-Piece: Jacaranda Petal Vortex Pad!
    if (this.petalVortexCooldown > 0) {
      this.petalVortexCooldown = Math.max(0, this.petalVortexCooldown - dt);
    }
    this.petalVortexGroup.rotation.y = elapsedSec * 4.2;
    this.petalVortexGroup.children.forEach((child, idx) => {
      child.position.y = 0.08 + idx * 0.34 + Math.sin(elapsedSec * 5 + idx) * 0.08;
    });
    if (walkingPhase && this.petalVortexCooldown <= 0) {
      const vd = Math.hypot(playerPos.x - PETAL_VORTEX_POS.x, playerPos.z - PETAL_VORTEX_POS.z);
      if (vd < 1.2 && jumpHeight < 0.45) {
        this.petalVortexCooldown = 1.4;
        events.vortexLaunched = true;
        this.spawnBurst(
          new THREE.Vector3(PETAL_VORTEX_POS.x, 0.7, PETAL_VORTEX_POS.z),
          '#c084fc',
          22,
          5.2
        );
      }
    }

    // 5.8 Leg 3 Set-Piece: Interactive Epping Oval Soccer Ball Kick-Back!
    if (!this.kickBallKicked) {
      this.kickBallGroup.position.y = 0.42 + Math.abs(Math.sin(elapsedSec * 3.8)) * 0.16;
      this.kickBallGroup.rotation.y = elapsedSec * 1.4;
      if (walkingPhase) {
        const kd = Math.hypot(
          playerPos.x - this.kickBallGroup.position.x,
          playerPos.z - this.kickBallGroup.position.z
        );
        if (kd < 1.15 && jumpHeight < 1.1) {
          this.kickBallKicked = true;
          this.kickBallVel.set(17.5, 11.2, -3.5);
          events.soccerBallKicked = true;
          this.spawnBurst(this.kickBallGroup.position.clone(), '#4ade80', 22, 5.2);
        }
      }
    } else if (this.kickBallVel.lengthSq() > 0.05) {
      this.kickBallGroup.position.addScaledVector(this.kickBallVel, dt);
      this.kickBallVel.y -= 18.5 * dt;
      this.kickBallGroup.rotation.z -= dt * 11;
      if (this.kickBallGroup.position.y < 0.42) {
        this.kickBallGroup.position.y = 0.42;
        if (Math.abs(this.kickBallVel.y) > 2.2) {
          this.kickBallVel.y = -this.kickBallVel.y * 0.55;
          this.kickBallVel.x *= 0.72;
          this.kickBallVel.z *= 0.72;
        } else {
          this.kickBallVel.set(0, 0, 0);
        }
      }
    }

    // 5.9 3 Secret Hidden Golden Koalas perched beside the footpath!
    for (const k of this.secretKoalas) {
      k.waveArm.rotation.z =
        (k.discovered ? 0.8 : 0.35) + Math.sin(elapsedSec * (k.discovered ? 12 : 4.5)) * 0.45;
      if (walkingPhase && !k.discovered && !events.koalaDiscovered) {
        const kd = Math.hypot(playerPos.x - k.pos.x, playerPos.z - k.pos.z);
        if (kd <= 5.5) {
          k.discovered = true;
          this.koalasFoundCount += 1;
          const burstPos = new THREE.Vector3(k.pos.x, 1.5, k.pos.z);
          this.spawnBurst(burstPos, '#fde047', 24, 5.4);
          events.koalaDiscovered = {
            index: this.koalasFoundCount,
            total: this.secretKoalas.length,
            worldPos: burstPos
          };
        }
      }
    }

    // 6. 6 Rain Puddles
    for (const p of this.puddles) {
      if (p.splashCooldown > 0) p.splashCooldown = Math.max(0, p.splashCooldown - dt);
      const ripplePhase = (elapsedSec * 0.9 + p.pos.x * 0.2) % 1;
      const rScale = 0.55 + ripplePhase * 0.95;
      p.rippleRing.scale.set(rScale, rScale, 1);
      (p.rippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - ripplePhase) * 0.68;

      if (walkingPhase) {
        const dist = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);
        if (dist <= p.radius - 0.12) {
          if (jumpHeight >= 0.35) {
            if (!p.cleanJumpAwarded) {
              p.cleanJumpAwarded = true;
              events.cleanPuddleJump = true;
              this.spawnBurst(
                new THREE.Vector3(playerPos.x, jumpHeight + 0.35, playerPos.z),
                '#fde047',
                12,
                3.6
              );
            }
          } else if (p.splashCooldown <= 0 && !superFeverActive) {
            p.splashCooldown = 1.9;
            events.puddleSplash = true;
            this.spawnBurst(
              new THREE.Vector3(playerPos.x, 0.25, playerPos.z),
              '#38bdf8',
              16,
              3.4
            );
          }
        }
      }
    }

    // 7. 4 Sydney Discovery Photo Spots
    let bestPhotoDist = 4.8;
    for (const spot of this.photoSpots) {
      if (spot.snapped) continue;
      spot.badgeMesh.position.y = 2.15 + Math.sin(elapsedSec * 3.4 + spot.pos.z) * 0.18;
      spot.badgeMesh.lookAt(cameraPosition.x, spot.badgeMesh.position.y, cameraPosition.z);
      const pulse = 1 + Math.sin(elapsedSec * 4.2) * 0.1;
      spot.ringMesh.scale.set(pulse, pulse, 1);

      if (walkingPhase) {
        const d = Math.hypot(playerPos.x - spot.pos.x, playerPos.z - spot.pos.z);
        if (d <= bestPhotoDist) {
          bestPhotoDist = d;
          events.nearbyPhotoSpot = spot;
        }
      }
    }

    // 8. Live Swooping Magpie Event on Leg 3 (Epping Oval: z in [-78, -32] and x >= 46)
    const inOvalZone =
      walkingPhase && playerPos.x >= 46 && playerPos.z >= -78 && playerPos.z <= -32;

    const sw = this.magpieSwoop;
    if (!walkingPhase) {
      this.magpieTargetRing.visible = false;
      this.magpieTargetMat.opacity = 0;
    } else if (sw.phase === 'idle') {
      this.magpieTargetRing.visible = false;
      if (inOvalZone) {
        sw.cooldown -= dt;
        if (sw.cooldown <= 0) {
          sw.phase = 'warning';
          sw.warningTimer = 1.5;
          sw.blocked = false;
          sw.wasTaunted = false;
          sw.targetPos = { ...playerPos };
          sw.startPos.copy(magpieGroup.position);
          events.magpieAlertStarted = true;
        }
      } else {
        sw.cooldown = Math.min(sw.cooldown, 2.5);
      }
    } else if (sw.phase === 'warning') {
      events.magpieWarningActive = true;
      sw.warningTimer -= dt;
      sw.targetPos.x += (playerPos.x - sw.targetPos.x) * Math.min(1, dt * 6.5);
      sw.targetPos.z += (playerPos.z - sw.targetPos.z) * Math.min(1, dt * 6.5);

      const t = Math.max(0, Math.min(1, 1 - sw.warningTimer / 1.5));
      this.magpieTargetRing.visible = true;
      this.magpieTargetRing.position.set(sw.targetPos.x, 0.12, sw.targetPos.z);
      const ringScale = 1.25 - t * 0.45 + Math.sin(elapsedSec * 22) * 0.08;
      this.magpieTargetRing.scale.set(ringScale, ringScale, 1);
      this.magpieTargetMat.color.set(t > 0.65 ? '#ef4444' : '#f97316');
      this.magpieTargetMat.opacity = 0.52 + 0.35 * Math.abs(Math.sin(elapsedSec * 16));

      const diveArc = Math.sin(t * Math.PI) * 1.1;
      const mx = THREE.MathUtils.lerp(sw.startPos.x, sw.targetPos.x, t);
      const my = THREE.MathUtils.lerp(sw.startPos.y, 2.05, t * t) + diveArc * (1 - t);
      const mz = THREE.MathUtils.lerp(sw.startPos.z, sw.targetPos.z, t);
      magpieGroup.position.set(mx, my, mz);
      magpieGroup.rotation.y = Math.atan2(
        sw.targetPos.x - sw.startPos.x,
        sw.targetPos.z - sw.startPos.z
      );

      const finishBlock = (viaStarShield: boolean): void => {
        sw.phase = 'recovering';
        sw.recoverTimer = 1.15;
        sw.blocked = true;
        sw.cooldown = 8.5;
        this.magpieTargetRing.visible = false;
        this.spawnBurst(
          new THREE.Vector3(playerPos.x, 2.1, playerPos.z),
          viaStarShield ? '#fde047' : sw.wasTaunted ? '#e879f9' : '#facc15',
          26,
          5.6
        );
        if (viaStarShield) {
          events.magpieStarShieldBlocked = true;
        } else if (sw.wasTaunted) {
          events.magpieTauntBlocked = true;
        } else {
          events.magpieBlocked = true;
        }
        sw.wasTaunted = false;
        events.magpieWarningActive = false;
      };

      if (shieldActive && t >= 0.2) {
        finishBlock(false);
      } else if (effectiveStarShield && t >= 0.72) {
        finishBlock(true);
      } else if (sw.warningTimer <= 0) {
        if (shieldActive) {
          finishBlock(false);
        } else if (effectiveStarShield) {
          finishBlock(true);
        } else {
          sw.phase = 'recovering';
          sw.recoverTimer = 1.15;
          sw.cooldown = 8.5;
          sw.wasTaunted = false;
          this.magpieTargetRing.visible = false;
          events.magpieWarningActive = false;
          if (!invulnActive) {
            events.magpieBonked = true;
            this.spawnBurst(
              new THREE.Vector3(playerPos.x, 1.9, playerPos.z),
              '#ef4444',
              16,
              4.2
            );
          }
        }
      }
    } else if (sw.phase === 'recovering') {
      sw.recoverTimer -= dt;
      this.magpieTargetRing.visible = false;
      magpieGroup.position.y += dt * 6.5;
      magpieGroup.position.x += dt * 4.5;
      if (sw.recoverTimer <= 0) {
        sw.phase = 'idle';
      }
    }

    // 9. Update 3D spark / scatter star particles
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= (s.isScatterStar ? 14.5 : 9.5) * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      if (s.mesh.position.y < 0.14) {
        s.mesh.position.y = 0.14;
        if (s.isScatterStar && s.vy < 0) {
          s.vy = -s.vy * 0.55;
        }
      }
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += dt * 6;
      s.mesh.rotation.y += dt * 7;
      const ratio = 1 - s.age / s.maxAge;
      s.mesh.scale.setScalar(s.isScatterStar ? 0.85 * Math.min(1, ratio * 1.6) : ratio);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }

    return events;
  }

  public isMagpieOverridingPosition(): boolean {
    return this.magpieSwoop.phase === 'warning' || this.magpieSwoop.phase === 'recovering';
  }
}
