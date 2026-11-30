import * as THREE from 'three';
import type { HatStyleId, PetTypeId } from './progression';
import type { GameModeId, Vec2 } from './types';

export interface CollectibleItem {
  id: string;
  kind: 'star' | 'gem';
  pos: Vec2;
  baseY: number;
  points: number;
  collected: boolean;
  mesh: THREE.Group;
}

export interface RainPuddle {
  id: string;
  pos: Vec2;
  radius: number;
  stormOnly: boolean;
  active: boolean;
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

export interface ExtrasStepEvents {
  collectedItems: { kind: 'star' | 'gem'; basePoints: number; worldPos: THREE.Vector3 }[];
  puddleSplash: boolean;
  cleanPuddleJump: boolean;
  magpieAlertStarted: boolean;
  magpieBlocked: boolean;
  magpieTauntBlocked: boolean;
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
}

const PUDDLE_LOCATIONS: {
  id: string;
  x: number;
  z: number;
  radius: number;
  stormOnly?: boolean;
}[] = [
  // 6 Base Rain Puddles (each has a Purple Jacaranda Super Gem above it!)
  { id: 'puddle-oxford-1', x: 46.5, z: 62.0, radius: 1.45 },
  { id: 'puddle-oxford-2', x: 36.5, z: 62.0, radius: 1.45 },
  { id: 'puddle-pembroke-n', x: 0.0, z: 51.0, radius: 1.45 },
  { id: 'puddle-pembroke-e', x: 38.0, z: -22.0, radius: 1.45 },
  { id: 'puddle-oval', x: 52.0, z: -64.0, radius: 1.45 },
  { id: 'puddle-norfolk', x: 52.0, z: -98.0, radius: 1.45 },
  // 5 Extra Sydney Storm Puddles (11 puddles total in Storm Mode!)
  { id: 'storm-puddle-1', x: 51.2, z: 62.0, radius: 1.35, stormOnly: true },
  { id: 'storm-puddle-2', x: 14.5, z: 62.0, radius: 1.35, stormOnly: true },
  { id: 'storm-puddle-3', x: 0.0, z: -9.0, radius: 1.35, stormOnly: true },
  { id: 'storm-puddle-4', x: 10.5, z: -22.0, radius: 1.35, stormOnly: true },
  { id: 'storm-puddle-5', x: 52.0, z: -84.0, radius: 1.35, stormOnly: true }
];

// 30 Golden Safety Stars strictly inside WALK_CORRIDORS along Legs 1–4
const STAR_LOCATIONS: Vec2[] = [
  // Leg 1 — Oxford St footpath (z = 62)
  { x: 64.0, z: 62.0 },
  { x: 53.0, z: 62.0 },
  { x: 41.5, z: 62.0 },
  { x: 32.0, z: 62.0 },
  { x: 16.0, z: 62.0 },
  { x: 4.0, z: 62.0 },
  // Leg 2a — Pembroke St North (x = 0)
  { x: 0.0, z: 57.0 },
  { x: 0.0, z: 46.0 },
  { x: 0.0, z: 37.0 },
  { x: 0.0, z: 29.0 },
  { x: 0.0, z: 10.0 },
  { x: 0.0, z: -4.0 },
  { x: 0.0, z: -14.0 },
  // Leg 2b — Pembroke St East (z = -22)
  { x: 6.0, z: -22.0 },
  { x: 13.0, z: -22.0 },
  { x: 30.0, z: -22.0 },
  { x: 45.0, z: -22.0 },
  { x: 51.5, z: -22.0 },
  // Leg 3 — Epping Oval (x = 52)
  { x: 52.0, z: -30.0 },
  { x: 52.0, z: -38.0 },
  { x: 52.0, z: -51.0 },
  { x: 52.0, z: -60.0 },
  { x: 52.0, z: -69.0 },
  { x: 52.0, z: -81.0 },
  // Leg 4 — Norfolk Rd East & School Plaza
  { x: 52.0, z: -89.0 },
  { x: 52.0, z: -106.0 },
  { x: 52.0, z: -112.0 },
  { x: 52.0, z: -129.0 },
  { x: 52.0, z: -134.5 },
  { x: 36.0, z: -136.0 }
];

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

function createCameraBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Glowing cyan rounded badge
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();

    // Camera icon silhouette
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
  public readonly puddles: RainPuddle[] = [];
  public readonly photoSpots: PhotoSpotRuntime[] = [];
  private readonly sparks: SparkParticle[] = [];

  // Magpie swoop warning target ring on the ground
  private readonly magpieTargetRing: THREE.Mesh;
  private readonly magpieTargetMat: THREE.MeshBasicMaterial;
  private gameMode: GameModeId = 'sunny';
  public readonly magpieSwoop: MagpieSwoopState = {
    phase: 'idle',
    cooldown: 2.6,
    warningTimer: 0,
    recoverTimer: 0,
    targetPos: { x: 52, z: -52 },
    startPos: new THREE.Vector3(58, 8.5, -52),
    blocked: false,
    wasTaunted: false
  };

  private readonly sparkGeo = new THREE.OctahedronGeometry(0.13, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Build 6 Rain Puddles & 6 Purple Jacaranda Super Gems right above them
    this.buildPuddles();
    this.buildCollectibles();

    // 2. Build 4 Sydney Discovery Photo Spots
    this.buildPhotoSpots();

    // 3. Build Magpie Warning Ring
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

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(def.radius, 24),
        puddleMat
      );
      disc.rotation.x = -Math.PI / 2;
      disc.receiveShadow = true;
      group.add(disc);

      // Subtle glossy inner highlight
      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(def.radius * 0.65, 20),
        new THREE.MeshBasicMaterial({
          color: '#bae6fd',
          transparent: true,
          opacity: 0.42
        })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.004;
      group.add(inner);

      // Animated white ripple ring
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

      const stormOnly = Boolean(def.stormOnly);
      group.visible = !stormOnly;
      this.scene.add(group);
      this.puddles.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        radius: def.radius,
        stormOnly,
        active: !stormOnly,
        cleanJumpAwarded: false,
        splashCooldown: 0,
        group,
        rippleRing
      });
    }
  }

  private buildCollectibles(): void {
    // 30 Golden Safety Stars at y = 0.95
    const starMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.62,
      roughness: 0.2,
      metalness: 0.45
    });
    const starCoreGeo = new THREE.OctahedronGeometry(0.32, 0);
    const starSpikeGeo = new THREE.ConeGeometry(0.14, 0.36, 4);

    STAR_LOCATIONS.forEach((loc, idx) => {
      const grp = new THREE.Group();
      grp.position.set(loc.x, 0.95, loc.z);

      const core = new THREE.Mesh(starCoreGeo, starMat);
      core.scale.set(1, 1.15, 0.52);
      core.castShadow = true;
      grp.add(core);

      // 4 crisp star points around core
      for (let k = 0; k < 4; k += 1) {
        const spike = new THREE.Mesh(starSpikeGeo, starMat);
        const angle = (k * Math.PI) / 2;
        spike.position.set(Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0);
        spike.rotation.z = angle - Math.PI / 2;
        grp.add(spike);
      }

      this.scene.add(grp);
      this.collectibles.push({
        id: `star-${idx + 1}`,
        kind: 'star',
        pos: { x: loc.x, z: loc.z },
        baseY: 0.95,
        points: 50,
        collected: false,
        mesh: grp
      });
    });

    // 6 Purple Jacaranda Super Gems at y = 1.85 directly above the 6 rain puddles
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

    PUDDLE_LOCATIONS.filter((p) => !p.stormOnly).forEach((p, idx) => {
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
        baseY: 1.85,
        points: 120,
        collected: false,
        mesh: grp
      });
    });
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
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.58, 0.86, 24),
        ringMat
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.1;
      group.add(ringMesh);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 1.5, 10),
        poleMat
      );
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

  public setGameMode(mode: GameModeId): void {
    this.gameMode = mode;
    for (const p of this.puddles) {
      p.active = !p.stormOnly || mode === 'storm';
      p.group.visible = p.active;
    }
    if (mode === 'magpie-chaos') {
      this.magpieSwoop.cooldown = Math.min(this.magpieSwoop.cooldown, 2.2);
    }
  }

  public resetForFreshRun(mode?: GameModeId): void {
    if (mode) {
      this.gameMode = mode;
    }
    for (const c of this.collectibles) {
      c.collected = false;
      c.mesh.visible = true;
    }
    for (const p of this.puddles) {
      p.active = !p.stormOnly || this.gameMode === 'storm';
      p.group.visible = p.active;
      p.cleanJumpAwarded = false;
      p.splashCooldown = 0;
    }
    for (const spot of this.photoSpots) {
      spot.snapped = false;
      spot.group.visible = true;
      (spot.ringMesh.material as THREE.MeshBasicMaterial).color.set('#38bdf8');
    }
    this.resetMagpieSwoop();
  }

  public resetMagpieSwoop(): void {
    this.magpieSwoop.phase = 'idle';
    this.magpieSwoop.cooldown = this.gameMode === 'magpie-chaos' ? 2.2 : 2.8;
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
      invulnActive,
      walkingPhase,
      cameraPosition,
      magpieGroup
    } = params;

    const events: ExtrasStepEvents = {
      collectedItems: [],
      puddleSplash: false,
      cleanPuddleJump: false,
      magpieAlertStarted: false,
      magpieBlocked: false,
      magpieTauntBlocked: false,
      magpieBonked: false,
      magpieWarningActive: false,
      nearbyPhotoSpot: null
    };

    // 1. Animate & check collectibles (30 Stars + 6 Jacaranda Super Gems)
    const playerCenterY = jumpHeight + 0.95;
    for (const c of this.collectibles) {
      if (c.collected) continue;
      c.mesh.rotation.y = elapsedSec * (c.kind === 'gem' ? 2.8 : 2.2) + c.pos.x;
      c.mesh.position.y = c.baseY + Math.sin(elapsedSec * 3.6 + c.pos.z * 0.4) * 0.14;

      if (walkingPhase) {
        const dist2D = Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z);
        const yDiff = Math.abs(playerCenterY - c.baseY);
        const pickupRadius = c.kind === 'gem' ? 1.25 : 1.18;
        const maxYDiff = c.kind === 'gem' ? 0.95 : 1.15;
        if (dist2D <= pickupRadius && yDiff <= maxYDiff) {
          c.collected = true;
          c.mesh.visible = false;
          const burstPos = new THREE.Vector3(c.pos.x, c.baseY, c.pos.z);
          this.spawnBurst(burstPos, c.kind === 'gem' ? '#c084fc' : '#facc15', c.kind === 'gem' ? 18 : 12);
          events.collectedItems.push({
            kind: c.kind,
            basePoints: c.points,
            worldPos: burstPos
          });
        }
      }
    }

    // 2. Animate & check Rain Puddles (6 base + 5 extra in Storm Mode)
    for (const p of this.puddles) {
      if (!p.active) continue;
      if (p.splashCooldown > 0) {
        p.splashCooldown = Math.max(0, p.splashCooldown - dt);
      }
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
          } else if (p.splashCooldown <= 0) {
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

    // 3. Animate & check 4 Sydney Discovery Photo Spots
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

    // 4. Live Swooping Magpie Event (Epping Oval normally, OR Pembroke East + Oval + Norfolk in Magpie Chaos!)
    const inStandardOval =
      playerPos.x >= 46 && playerPos.z >= -78 && playerPos.z <= -32;
    const inChaosZone =
      (playerPos.z >= -26 && playerPos.z <= -18 && playerPos.x >= 6) ||
      (playerPos.x >= 44 && playerPos.z >= -130 && playerPos.z <= -22);
    const inMagpieZone =
      walkingPhase &&
      (this.gameMode === 'magpie-chaos' ? inChaosZone : inStandardOval);
    const nextCooldown = this.gameMode === 'magpie-chaos' ? 4.5 : 8.5;

    const sw = this.magpieSwoop;
    if (!walkingPhase) {
      this.magpieTargetRing.visible = false;
      this.magpieTargetMat.opacity = 0;
    } else if (sw.phase === 'idle') {
      this.magpieTargetRing.visible = false;
      if (inMagpieZone) {
        sw.cooldown -= dt;
        if (sw.cooldown <= 0) {
          sw.phase = 'warning';
          sw.warningTimer = 1.5;
          sw.blocked = false;
          sw.wasTaunted = false;
          sw.targetPos = { ...playerPos };
          if (this.gameMode === 'magpie-chaos') {
            sw.startPos.set(
              playerPos.x + (Math.random() > 0.5 ? 9 : -9),
              8.8,
              playerPos.z - 6
            );
            magpieGroup.position.copy(sw.startPos);
          } else {
            sw.startPos.copy(magpieGroup.position);
          }
          events.magpieAlertStarted = true;
        }
      } else {
        sw.cooldown = Math.min(sw.cooldown, 2.5);
      }
    } else if (sw.phase === 'warning') {
      events.magpieWarningActive = true;
      sw.warningTimer -= dt;
      // Smoothly track player position while warning ring pulses
      sw.targetPos.x += (playerPos.x - sw.targetPos.x) * Math.min(1, dt * 6.5);
      sw.targetPos.z += (playerPos.z - sw.targetPos.z) * Math.min(1, dt * 6.5);

      const t = Math.max(0, Math.min(1, 1 - sw.warningTimer / 1.5));
      this.magpieTargetRing.visible = true;
      this.magpieTargetRing.position.set(sw.targetPos.x, 0.12, sw.targetPos.z);
      const ringScale = 1.25 - t * 0.45 + Math.sin(elapsedSec * 22) * 0.08;
      this.magpieTargetRing.scale.set(ringScale, ringScale, 1);
      this.magpieTargetMat.color.set(t > 0.65 ? '#ef4444' : '#f97316');
      this.magpieTargetMat.opacity = 0.52 + 0.35 * Math.abs(Math.sin(elapsedSec * 16));

      // Drive 3D Magpie diving straight toward player!
      const diveArc = Math.sin(t * Math.PI) * 1.1;
      const mx = THREE.MathUtils.lerp(sw.startPos.x, sw.targetPos.x, t);
      const my = THREE.MathUtils.lerp(sw.startPos.y, 2.05, t * t) + diveArc * (1 - t);
      const mz = THREE.MathUtils.lerp(sw.startPos.z, sw.targetPos.z, t);
      magpieGroup.position.set(mx, my, mz);
      magpieGroup.rotation.y = Math.atan2(
        sw.targetPos.x - sw.startPos.x,
        sw.targetPos.z - sw.startPos.z
      );

      // If player triggers Shield in time while swoop is close (or anytime during warning!)
      if (shieldActive && t >= 0.2) {
        sw.phase = 'recovering';
        sw.recoverTimer = 1.15;
        sw.blocked = true;
        sw.cooldown = nextCooldown;
        this.magpieTargetRing.visible = false;
        this.spawnBurst(
          new THREE.Vector3(playerPos.x, 2.1, playerPos.z),
          sw.wasTaunted ? '#e879f9' : '#facc15',
          24,
          5.4
        );
        if (sw.wasTaunted) {
          events.magpieTauntBlocked = true;
        } else {
          events.magpieBlocked = true;
        }
        sw.wasTaunted = false;
        events.magpieWarningActive = false;
      } else if (sw.warningTimer <= 0) {
        sw.phase = 'recovering';
        sw.recoverTimer = 1.15;
        sw.cooldown = nextCooldown;
        this.magpieTargetRing.visible = false;
        events.magpieWarningActive = false;

        if (shieldActive) {
          sw.blocked = true;
          this.spawnBurst(
            new THREE.Vector3(playerPos.x, 2.1, playerPos.z),
            sw.wasTaunted ? '#e879f9' : '#facc15',
            24,
            5.4
          );
          if (sw.wasTaunted) {
            events.magpieTauntBlocked = true;
          } else {
            events.magpieBlocked = true;
          }
        } else if (!invulnActive) {
          events.magpieBonked = true;
          this.spawnBurst(
            new THREE.Vector3(playerPos.x, 1.9, playerPos.z),
            '#ef4444',
            16,
            4.2
          );
        }
        sw.wasTaunted = false;
      }
    } else if (sw.phase === 'recovering') {
      sw.recoverTimer -= dt;
      this.magpieTargetRing.visible = false;
      // Climb dramatically back up into the eucalyptus canopy
      magpieGroup.position.y += dt * 6.5;
      magpieGroup.position.x += dt * 4.5;
      if (sw.recoverTimer <= 0) {
        sw.phase = 'idle';
      }
    }

    // 5. Update 3D spark / splash particles
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= 9.5 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.08, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += dt * 6;
      s.mesh.rotation.y += dt * 7;
      const ratio = 1 - s.age / s.maxAge;
      s.mesh.scale.setScalar(ratio);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }

    return events;
  }

  public isMagpieOverridingPosition(): boolean {
    return this.magpieSwoop.phase === 'warning' || this.magpieSwoop.phase === 'recovering';
  }
}

/**
 * Builds the player's equipped cosmetic hat mesh (works identically on GLB char-kid & fallback avatar).
 */
export function buildCosmeticHatMesh(style: HatStyleId): THREE.Group {
  const hat = new THREE.Group();
  hat.name = `cosmetic-hat-${style}`;
  hat.userData.keepWithGlb = true;

  const markKeep = (obj: THREE.Object3D): void => {
    obj.userData.keepWithGlb = true;
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  };

  if (style === 'navy-school') {
    const navy = new THREE.MeshStandardMaterial({ color: '#162d59', roughness: 0.75 });
    const gold = new THREE.MeshStandardMaterial({ color: '#f2b705', roughness: 0.45, metalness: 0.15 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.024, 20), navy);
    brim.position.y = 0.012;
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.009, 8, 24), gold);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.006;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.125, 18), navy);
    crown.position.y = 0.075;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.174, 0.034, 18), gold);
    ribbon.position.y = 0.04;
    const crest = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 12), gold);
    crest.rotation.x = Math.PI / 2;
    crest.position.set(0, 0.08, 0.158);
    [brim, trim, crown, ribbon, crest].forEach((m) => {
      markKeep(m);
      hat.add(m);
    });
  } else if (style === 'gold-star') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#b45309',
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.55
    });
    const whiteBand = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
    const starMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.4
    });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 0.026, 20), goldMat);
    brim.position.y = 0.012;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.175, 0.13, 18), goldMat);
    crown.position.y = 0.078;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.178, 0.036, 18), whiteBand);
    band.position.y = 0.042;
    const frontStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), starMat);
    frontStar.position.set(0, 0.095, 0.17);
    const topStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), starMat);
    topStar.position.set(0, 0.185, 0);
    [brim, crown, band, frontStar, topStar].forEach((m) => {
      markKeep(m);
      hat.add(m);
    });
  } else if (style === 'aussie-cork') {
    const tan = new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.8 });
    const leather = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.65 });
    const corkMat = new THREE.MeshStandardMaterial({ color: '#d6b385', roughness: 0.9 });
    const stringMat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.8 });

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.024, 20), tan);
    brim.position.y = 0.012;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.172, 0.145, 18), tan);
    crown.position.y = 0.082;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.176, 0.036, 18), leather);
    band.position.y = 0.042;
    [brim, crown, band].forEach((m) => {
      markKeep(m);
      hat.add(m);
    });

    // 6 iconic Aussie swinging corks around the brim!
    for (let i = 0; i < 6; i += 1) {
      const ang = (i / 6) * Math.PI * 2 + 0.3;
      const rx = Math.cos(ang) * 0.31;
      const rz = Math.sin(ang) * 0.31;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.09, 6), stringMat);
      cord.position.set(rx, -0.04, rz);
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.017, 0.048, 8), corkMat);
      cork.position.set(rx, -0.09, rz);
      markKeep(cord);
      markKeep(cork);
      hat.add(cord, cork);
    }
  } else {
    // rainbow-cap
    const colors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 })
    );
    dome.position.y = 0.02;
    markKeep(dome);
    hat.add(dome);

    // Rainbow striped bands across cap
    colors.forEach((hex, idx) => {
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.172 - idx * 0.012, 0.018, 8, 18),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35 })
      );
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = 0.035 + idx * 0.026;
      markKeep(stripe);
      hat.add(stripe);
    });

    // Sporty cyan front visor (+Z)
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.022, 0.22),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.35 })
    );
    visor.position.set(0, 0.022, 0.19);
    visor.rotation.x = 0.08;
    markKeep(visor);
    hat.add(visor);

    // Glowing rainbow star pom-pom on top
    const pom = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.052, 0),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#ec4899',
        emissiveIntensity: 0.65
      })
    );
    pom.position.y = 0.23;
    markKeep(pom);
    hat.add(pom);
  }

  return hat;
}

export interface BuddyPetRig {
  group: THREE.Group;
  body: THREE.Group;
  tail?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
}

/**
 * Builds a cute sculpted multi-part 3D Buddy Pet (puppy, koala, or kookaburra).
 */
export function buildBuddyPetMesh(petType: PetTypeId): BuddyPetRig | null {
  if (petType === 'none') return null;

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const shadowify = (m: THREE.Mesh): THREE.Mesh => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  if (petType === 'puppy') {
    const fur = new THREE.MeshStandardMaterial({ color: '#e5a955', roughness: 0.72 });
    const earMat = new THREE.MeshStandardMaterial({ color: '#b4742a', roughness: 0.78 });
    const dark = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });

    const torso = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.56), fur));
    torso.position.y = 0.32;
    body.add(torso);

    const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), fur));
    head.position.set(0, 0.52, 0.28);
    body.add(head);

    const snout = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.18), fur));
    snout.position.set(0, 0.47, 0.45);
    body.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), dark);
    nose.position.set(0, 0.5, 0.54);
    body.add(nose);

    for (const ex of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), dark);
      eye.position.set(ex, 0.56, 0.45);
      body.add(eye);
    }

    for (const ex of [-0.2, 0.2]) {
      const ear = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.14), earMat));
      ear.position.set(ex, 0.48, 0.24);
      ear.rotation.z = ex > 0 ? -0.25 : 0.25;
      body.add(ear);
    }

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.41, 0.22);
    body.add(collar);

    for (const lx of [-0.12, 0.12]) {
      for (const lz of [-0.18, 0.18]) {
        const paw = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), fur));
        paw.position.set(lx, 0.11, lz);
        body.add(paw);
      }
    }

    const tail = shadowify(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.28, 8), earMat));
    tail.position.set(0, 0.46, -0.32);
    tail.rotation.x = -0.7;
    body.add(tail);

    return { group, body, tail };
  }

  if (petType === 'koala') {
    const grey = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 });
    const cream = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 });
    const charcoal = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.6 });

    const torso = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), grey));
    torso.scale.set(1, 1.15, 0.92);
    torso.position.y = 0.34;
    body.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), cream);
    belly.position.set(0, 0.32, 0.12);
    body.add(belly);

    const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), grey));
    head.position.set(0, 0.64, 0.06);
    body.add(head);

    // Big fluffy round koala ears with white inner tufts
    for (const ex of [-0.24, 0.24]) {
      const ear = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), grey));
      ear.scale.set(1, 1, 0.55);
      ear.position.set(ex, 0.72, 0.02);
      body.add(ear);

      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), cream);
      tuft.position.set(ex * 0.96, 0.72, 0.06);
      body.add(tuft);
    }

    // Iconic oval charcoal koala nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), charcoal);
    nose.scale.set(0.8, 1.25, 0.75);
    nose.position.set(0, 0.63, 0.28);
    body.add(nose);

    for (const ex of [-0.09, 0.09]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), charcoal);
      eye.position.set(ex, 0.68, 0.26);
      body.add(eye);
    }

    // Little gum leaf held by koala
    const leaf = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.03), leafMat));
    leaf.position.set(0.2, 0.42, 0.22);
    leaf.rotation.z = -0.5;
    body.add(leaf);

    return { group, body };
  }

  // kookaburra
  const cream = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.75 });
  const brown = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 });
  const skyBlue = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35 });

  const torso = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), cream));
  torso.scale.set(0.95, 1.15, 1.1);
  torso.position.y = 0.75;
  body.add(torso);

  const head = shadowify(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), cream));
  head.position.set(0, 1.0, 0.08);
  body.add(head);

  const crownCap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), brown);
  crownCap.scale.set(1, 0.55, 1);
  crownCap.position.set(0, 1.12, 0.06);
  body.add(crownCap);

  const beak = shadowify(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 8), beakMat));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.98, 0.34);
  body.add(beak);

  for (const ex of [-0.09, 0.09]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), dark);
    eye.position.set(ex, 1.03, 0.24);
    body.add(eye);
  }

  const wingGeo = new THREE.BoxGeometry(0.32, 0.06, 0.26);
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.2, 0.82, 0);
  const lwMesh = shadowify(new THREE.Mesh(wingGeo, brown));
  lwMesh.position.x = -0.14;
  const lwPatch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.14), skyBlue);
  lwPatch.position.x = -0.1;
  leftWing.add(lwMesh, lwPatch);
  body.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.2, 0.82, 0);
  const rwMesh = shadowify(new THREE.Mesh(wingGeo, brown));
  rwMesh.position.x = 0.14;
  const rwPatch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.14), skyBlue);
  rwPatch.position.x = 0.1;
  rightWing.add(rwMesh, rwPatch);
  body.add(rightWing);

  const tail = shadowify(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.3), brown));
  tail.position.set(0, 0.65, -0.26);
  tail.rotation.x = -0.3;
  body.add(tail);

  return { group, body, tail, leftWing, rightWing };
}
