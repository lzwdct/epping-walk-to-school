import * as THREE from 'three';
import type { Vec2 } from './types';

export interface ToyboxStepEvents {
  scooterMounted: boolean;
  crossingButtonPressed: { label: string; worldPos: THREE.Vector3 } | null;
  redCoinStarted: boolean;
  redCoinCollected: { count: number; total: number; worldPos: THREE.Vector3 } | null;
  redCoinJackpot: boolean;
  redCoinExpired: boolean;
  redCoinActive: boolean;
  redCoinCount: number;
  redCoinTimeLeft: number;
  balloonPopped: { count: number; total: number; color: string; worldPos: THREE.Vector3 } | null;
  balloonMaster: boolean;
  nearFetchDog: boolean;
  ecoDunked: { count: number; total: number; worldPos: THREE.Vector3 } | null;
  ecoHero: boolean;
}

interface ParkedScooter {
  id: string;
  pos: Vec2;
  taken: boolean;
  group: THREE.Group;
  halo: THREE.Mesh;
}

interface CrossingButtonPost {
  id: string;
  label: string;
  pos: Vec2;
  pressed: boolean;
  group: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
}

interface RedCoinItem {
  id: string;
  pos: Vec2;
  baseY: number;
  collected: boolean;
  mesh: THREE.Group;
}

interface PartyBalloon {
  id: string;
  pos: Vec2;
  baseY: number;
  color: string;
  popped: boolean;
  group: THREE.Group;
}

interface EcoBottleDunk {
  id: string;
  bottlePos: Vec2;
  binPos: Vec2;
  state: 'idle' | 'flying' | 'dunked';
  flightT: number;
  bottleMesh: THREE.Group;
  binLid: THREE.Mesh;
  lidBounceAge: number;
}

interface ToyboxBurst {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

const PARKED_SCOOTERS: { id: string; x: number; z: number; rotY: number }[] = [
  { id: 'scooter-oxford', x: 38.4, z: 62.0, rotY: -Math.PI / 2 },
  { id: 'scooter-oval', x: 52.0, z: -34.2, rotY: Math.PI }
];

const CROSSING_BUTTONS: { id: string; label: string; x: number; z: number }[] = [
  { id: 'pb5-pembroke', label: 'Pembroke St Crossing', x: 2.1, z: 24.6 },
  { id: 'pb5-norfolk', label: 'Norfolk Rd School Crossing', x: 52.2, z: -132.2 }
];

const RED_RING_POS: Vec2 = { x: 4.0, z: -22.0 };
const RED_COINS_DEF: { x: number; z: number; y: number }[] = [
  { x: 10.0, z: -22.0, y: 1.05 },
  { x: 18.0, z: -22.0, y: 1.65 },
  { x: 28.0, z: -22.0, y: 1.05 },
  { x: 38.0, z: -22.0, y: 1.65 },
  { x: 46.0, z: -22.0, y: 1.05 }
];

const BALLOON_DEFS: { x: number; z: number; y: number; color: string }[] = [
  { x: 52.0, z: -40.0, y: 2.2, color: '#ef4444' },
  { x: 51.2, z: -52.0, y: 2.8, color: '#38bdf8' },
  { x: 52.8, z: -60.0, y: 2.3, color: '#facc15' },
  { x: 51.5, z: -68.0, y: 3.1, color: '#a855f7' },
  { x: 52.5, z: -78.0, y: 2.5, color: '#84cc16' },
  { x: 52.0, z: -84.0, y: 3.2, color: '#ec4899' }
];

const FETCH_SPOT_POS: Vec2 = { x: 55.2, z: -60.0 };
const FETCH_LANDING_POS: Vec2 = { x: 68.0, z: -60.0 };

const ECO_DUNK_DEFS: { id: string; bx: number; bz: number; binX: number; binZ: number }[] = [
  { id: 'eco-1', bx: 48.0, bz: 62.6, binX: 49.5, binZ: 64.6 },
  { id: 'eco-2', bx: 6.0, bz: 62.6, binX: 7.5, binZ: 64.6 },
  { id: 'eco-3', bx: 0.8, bz: -6.0, binX: 2.8, binZ: -6.0 },
  { id: 'eco-4', bx: 51.2, bz: -108.0, binX: 54.6, binZ: -108.0 }
];

/**
 * Reusable 3D red-and-gold Kick-Scooter (used both parked on footpath and mounted under player feet!).
 */
export function buildKickScooterMesh(): {
  group: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
} {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    roughness: 0.28,
    metalness: 0.45
  });
  const gold = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#d97706',
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.55
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.2,
    metalness: 0.8
  });
  const tire = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.8 });

  const markKeep = (obj: THREE.Object3D): void => {
    obj.userData.keepWithGlb = true;
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
    }
  };

  // Deck (forward is +Z)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 1.08), red);
  deck.position.set(0, 0.14, 0.02);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.86), gold);
  grip.position.set(0, 0.145, 0.0);

  // Angled steering stem + handlebars at +Z front
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.02, 10), chrome);
  stem.position.set(0, 0.62, 0.44);
  stem.rotation.x = -0.14;

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 10), chrome);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.1, 0.37);

  const gripL = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.15, 8), red);
  gripL.rotation.z = Math.PI / 2;
  gripL.position.set(-0.27, 1.1, 0.37);
  const gripR = gripL.clone();
  gripR.position.x = 0.27;

  // Spinning front & rear wheels
  const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const frontWheel = new THREE.Mesh(wheelGeo, tire);
  frontWheel.position.set(0, 0.11, 0.54);
  const rearWheel = new THREE.Mesh(wheelGeo, tire);
  rearWheel.position.set(0, 0.11, -0.48);

  const hubGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 10);
  hubGeo.rotateZ(Math.PI / 2);
  frontWheel.add(new THREE.Mesh(hubGeo, gold));
  rearWheel.add(new THREE.Mesh(hubGeo, gold));

  // Safety cyan-gold glow ring under deck
  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.62, 22),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide
    })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.04;

  [deck, grip, stem, bar, gripL, gripR, frontWheel, rearWheel, glowRing].forEach((m) => {
    markKeep(m);
    group.add(m);
  });
  group.userData.keepWithGlb = true;
  return { group, frontWheel, rearWheel };
}

export class ToyboxExtrasManager {
  private readonly scene: THREE.Scene;
  private readonly parkedScooters: ParkedScooter[] = [];
  private readonly crossingButtons: CrossingButtonPost[] = [];
  private readonly redCoins: RedCoinItem[] = [];
  private readonly balloons: PartyBalloon[] = [];
  private readonly ecoDunks: EcoBottleDunk[] = [];
  private readonly bursts: ToyboxBurst[] = [];

  private readonly burstGeo = new THREE.OctahedronGeometry(0.13, 0);

  // Red Coin 15s Timed Challenge
  private redRingGroup!: THREE.Group;
  private redRingTriggered = false;
  private redCoinActive = false;
  private redCoinTimer = 0;
  private redCoinCollectedCount = 0;

  // Balloons & Eco counters
  private balloonsPoppedCount = 0;
  private ecoDunkedCount = 0;

  // Interactive Friendly Park Dog "Play Fetch!"
  private fetchOwnerArm!: THREE.Group;
  private fetchDogGroup!: THREE.Group;
  private fetchDogTail!: THREE.Object3D;
  private fetchBallMarker!: THREE.Mesh;
  private fetchBallMesh!: THREE.Mesh;
  private fetchState: 'idle' | 'ball-flying' | 'dog-chasing' | 'dog-returning' | 'done' = 'idle';
  private fetchAnimT = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildParkedScooters();
    this.buildCrossingButtons();
    this.buildRedCoinChallenge();
    this.buildPartyBalloons();
    this.buildFriendlyFetchDog();
    this.buildEcoSlamDunks();
  }

  private buildParkedScooters(): void {
    for (const def of PARKED_SCOOTERS) {
      const built = buildKickScooterMesh();
      const group = new THREE.Group();
      group.position.set(def.x, 0.08, def.z);
      group.rotation.y = def.rotY;
      group.add(built.group);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 1.05, 24),
        new THREE.MeshBasicMaterial({
          color: '#facc15',
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.03;
      group.add(halo);

      this.scene.add(group);
      this.parkedScooters.push({
        id: def.id,
        pos: { x: def.x, z: def.z },
        taken: false,
        group,
        halo
      });
    }
  }

  private buildCrossingButtons(): void {
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.35,
      metalness: 0.7
    });
    const yellowBoxMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.35
    });
    const metalBtnMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.25,
      metalness: 0.85
    });

    for (const def of CROSSING_BUTTONS) {
      const group = new THREE.Group();
      group.position.set(def.x, 0, def.z);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.65, 10), poleMat);
      pole.position.y = 0.82;
      pole.castShadow = true;
      group.add(pole);

      // Iconic Australian Yellow PB/5 push-button box
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.18), yellowBoxMat);
      box.position.set(0, 1.08, 0.09);
      box.castShadow = true;
      group.add(box);

      // Tactile round chrome button plate
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 14), metalBtnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, 1.04, 0.19);
      group.add(btn);

      // Glowing indicator dome on top (amber -> bright green when pressed!)
      const ledMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.9,
        roughness: 0.2
      });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), ledMat);
      led.position.y = 1.72;
      group.add(led);

      this.scene.add(group);
      this.crossingButtons.push({
        id: def.id,
        label: def.label,
        pos: { x: def.x, z: def.z },
        pressed: false,
        group,
        ledMat
      });
    }
  }

  private buildRedCoinChallenge(): void {
    // Glowing Red Ring Gate at Leg 2 Jacaranda Walk (x: 4, z: -22)
    const ringGrp = new THREE.Group();
    ringGrp.position.set(RED_RING_POS.x, 1.65, RED_RING_POS.z);
    ringGrp.rotation.y = Math.PI / 2;

    const ringMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.5
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.14, 14, 32), ringMat);
    ring.castShadow = true;
    ringGrp.add(ring);
    this.redRingGroup = ringGrp;
    this.scene.add(ringGrp);

    // 5 Large Spinning Glowing Red Coins (hidden until ring gate is crossed!)
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#b91c1c',
      emissiveIntensity: 0.78,
      roughness: 0.18,
      metalness: 0.6
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.7
    });
    const coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.11, 20);
    coinGeo.rotateX(Math.PI / 2);
    const rimGeo = new THREE.TorusGeometry(0.46, 0.055, 8, 20);

    RED_COINS_DEF.forEach((def, idx) => {
      const grp = new THREE.Group();
      grp.position.set(def.x, def.y, def.z);
      const disc = new THREE.Mesh(coinGeo, coinMat);
      disc.castShadow = true;
      const rim = new THREE.Mesh(rimGeo, rimMat);
      grp.add(disc, rim);
      grp.visible = false;
      this.scene.add(grp);

      this.redCoins.push({
        id: `red-coin-${idx + 1}`,
        pos: { x: def.x, z: def.z },
        baseY: def.y,
        collected: false,
        mesh: grp
      });
    });
  }

  private buildPartyBalloons(): void {
    const stringMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const balloonGeo = new THREE.SphereGeometry(0.48, 16, 14);
    const knotGeo = new THREE.ConeGeometry(0.09, 0.14, 8);

    BALLOON_DEFS.forEach((def, idx) => {
      const group = new THREE.Group();
      group.position.set(def.x, def.y, def.z);

      const mat = new THREE.MeshStandardMaterial({
        color: def.color,
        emissive: def.color,
        emissiveIntensity: 0.25,
        roughness: 0.18,
        metalness: 0.1
      });
      const body = new THREE.Mesh(balloonGeo, mat);
      body.scale.set(0.95, 1.15, 0.95);
      body.castShadow = true;
      group.add(body);

      const knot = new THREE.Mesh(knotGeo, mat);
      knot.position.y = -0.56;
      group.add(knot);

      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.15, 6), stringMat);
      string.position.y = -1.16;
      group.add(string);

      this.scene.add(group);
      this.balloons.push({
        id: `balloon-${idx + 1}`,
        pos: { x: def.x, z: def.z },
        baseY: def.y,
        color: def.color,
        popped: false,
        group
      });
    });
  }

  private buildFriendlyFetchDog(): void {
    // Smiling Park Dog Owner beside Epping Oval footpath (55.2, -60)
    const owner = new THREE.Group();
    owner.position.set(FETCH_SPOT_POS.x + 0.5, 0, FETCH_SPOT_POS.z - 1.1);
    owner.rotation.y = -Math.PI / 2;

    const shirt = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.65 });
    const pants = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.75 });
    const skin = new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.65 });

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.95, 0.34), pants);
    legs.position.y = 0.48;
    legs.castShadow = true;
    owner.add(legs);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.85, 0.38), shirt);
    torso.position.y = 1.38;
    torso.castShadow = true;
    owner.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), skin);
    head.position.y = 2.04;
    head.castShadow = true;
    owner.add(head);

    const arm = new THREE.Group();
    arm.position.set(0.42, 1.68, 0);
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.2), shirt);
    armMesh.position.y = -0.24;
    arm.add(armMesh);
    owner.add(arm);

    this.fetchOwnerArm = arm;
    this.scene.add(owner);

    // Cute Friendly Park Puppy right next to owner!
    const dog = new THREE.Group();
    dog.position.set(FETCH_SPOT_POS.x, 0, FETCH_SPOT_POS.z);
    dog.rotation.y = -Math.PI / 2;

    const fur = new THREE.MeshStandardMaterial({ color: '#e5a955', roughness: 0.72 });
    const earMat = new THREE.MeshStandardMaterial({ color: '#b4742a', roughness: 0.78 });
    const dark = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 });

    const torsoDog = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.66), fur);
    torsoDog.position.y = 0.36;
    torsoDog.castShadow = true;
    dog.add(torsoDog);

    const headDog = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), fur);
    headDog.position.set(0, 0.58, 0.32);
    headDog.castShadow = true;
    dog.add(headDog);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.2), fur);
    snout.position.set(0, 0.53, 0.52);
    dog.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), dark);
    nose.position.set(0, 0.56, 0.62);
    dog.add(nose);

    for (const ex of [-0.22, 0.22]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.16), earMat);
      ear.position.set(ex, 0.54, 0.28);
      dog.add(ear);
    }

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 16), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.46, 0.26);
    dog.add(collar);

    for (const lx of [-0.14, 0.14]) {
      for (const lz of [-0.22, 0.22]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 8), fur);
        leg.position.set(lx, 0.12, lz);
        dog.add(leg);
      }
    }

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.32, 8), earMat);
    tail.position.set(0, 0.54, -0.36);
    tail.rotation.x = -0.65;
    dog.add(tail);

    this.fetchDogGroup = dog;
    this.fetchDogTail = tail;
    this.scene.add(dog);

    // Floating glowing yellow tennis ball indicator above dog
    const ballMat = new THREE.MeshStandardMaterial({
      color: '#bef264',
      emissive: '#84cc16',
      emissiveIntensity: 0.85,
      roughness: 0.3
    });
    this.fetchBallMarker = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), ballMat);
    this.fetchBallMarker.position.set(FETCH_SPOT_POS.x, 1.55, FETCH_SPOT_POS.z);
    this.scene.add(this.fetchBallMarker);

    // Live thrown tennis ball mesh
    this.fetchBallMesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), ballMat);
    this.fetchBallMesh.visible = false;
    this.scene.add(this.fetchBallMesh);
  }

  private buildEcoSlamDunks(): void {
    const binBodyMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 });
    const binYellowLidMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.25,
      roughness: 0.35
    });
    const bottleMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.35
    });
    const capMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });

    for (const def of ECO_DUNK_DEFS) {
      // Iconic Yellow-Lidded Aussie Council Recycling Wheelie Bin
      const binGrp = new THREE.Group();
      binGrp.position.set(def.binX, 0, def.binZ);

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.05, 0.74), binBodyMat);
      body.position.y = 0.54;
      body.castShadow = true;
      body.receiveShadow = true;
      binGrp.add(body);

      const binLid = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.14, 0.82), binYellowLidMat);
      binLid.position.y = 1.12;
      binLid.castShadow = true;
      binGrp.add(binLid);

      this.scene.add(binGrp);

      // Sparkly misplaced recyclable bottle on the footpath
      const bottleMesh = new THREE.Group();
      bottleMesh.position.set(def.bx, 0.34, def.bz);

      const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.44, 12), bottleMat);
      bBody.castShadow = true;
      const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.14, 10), bottleMat);
      bNeck.position.y = 0.28;
      const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 10), capMat);
      bCap.position.y = 0.36;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.44, 18),
        new THREE.MeshBasicMaterial({
          color: '#4ade80',
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.22;
      bottleMesh.add(bBody, bNeck, bCap, ring);

      this.scene.add(bottleMesh);

      this.ecoDunks.push({
        id: def.id,
        bottlePos: { x: def.bx, z: def.bz },
        binPos: { x: def.binX, z: def.binZ },
        state: 'idle',
        flightT: 0,
        bottleMesh,
        binLid,
        lidBounceAge: 99
      });
    }
  }

  public spawnBurst(pos: THREE.Vector3, colorHex: string, count = 14, speed = 4.4): void {
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95
      });
      const mesh = new THREE.Mesh(this.burstGeo, mat);
      mesh.position.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const horiz = (0.35 + Math.random() * 0.85) * speed;
      this.scene.add(mesh);
      this.bursts.push({
        mesh,
        vx: Math.cos(ang) * horiz,
        vy: 2.4 + Math.random() * speed,
        vz: Math.sin(ang) * horiz,
        age: 0,
        maxAge: 0.48 + Math.random() * 0.3
      });
    }
  }

  public tryPressCrossingButton(playerPos: Vec2): { label: string; worldPos: THREE.Vector3 } | null {
    for (const post of this.crossingButtons) {
      if (post.pressed) continue;
      if (Math.hypot(playerPos.x - post.pos.x, playerPos.z - post.pos.z) <= 3.2) {
        return this.pressButtonPost(post);
      }
    }
    return null;
  }

  private pressButtonPost(post: CrossingButtonPost): { label: string; worldPos: THREE.Vector3 } {
    post.pressed = true;
    post.ledMat.color.set('#22c55e');
    post.ledMat.emissive.set('#16a34a');
    post.ledMat.emissiveIntensity = 1.85;
    const worldPos = new THREE.Vector3(post.pos.x, 1.85, post.pos.z);
    this.spawnBurst(worldPos, '#4ade80', 22, 4.8);
    return { label: post.label, worldPos };
  }

  public triggerDogFetch(playerPos: Vec2): boolean {
    if (this.fetchState !== 'idle') return false;
    const dist = Math.hypot(playerPos.x - FETCH_SPOT_POS.x, playerPos.z - FETCH_SPOT_POS.z);
    if (dist > 6.5) return false;

    this.fetchState = 'ball-flying';
    this.fetchAnimT = 0;
    this.fetchBallMarker.visible = false;
    this.fetchBallMesh.visible = true;
    this.fetchBallMesh.position.set(playerPos.x, 1.35, playerPos.z);
    this.spawnBurst(new THREE.Vector3(FETCH_SPOT_POS.x, 1.2, FETCH_SPOT_POS.z), '#fde047', 16, 4.4);
    return true;
  }

  public resetForFreshRun(): void {
    for (const s of this.parkedScooters) {
      s.taken = false;
      s.group.visible = true;
    }

    for (const post of this.crossingButtons) {
      post.pressed = false;
      post.ledMat.color.set('#f59e0b');
      post.ledMat.emissive.set('#d97706');
      post.ledMat.emissiveIntensity = 0.9;
    }

    this.redRingTriggered = false;
    this.redCoinActive = false;
    this.redCoinTimer = 0;
    this.redCoinCollectedCount = 0;
    this.redRingGroup.visible = true;
    for (const rc of this.redCoins) {
      rc.collected = false;
      rc.mesh.visible = false;
    }

    this.balloonsPoppedCount = 0;
    for (const b of this.balloons) {
      b.popped = false;
      b.group.visible = true;
    }

    this.fetchState = 'idle';
    this.fetchAnimT = 0;
    this.fetchDogGroup.position.set(FETCH_SPOT_POS.x, 0, FETCH_SPOT_POS.z);
    this.fetchDogGroup.rotation.y = -Math.PI / 2;
    this.fetchBallMarker.visible = true;
    this.fetchBallMesh.visible = false;

    this.ecoDunkedCount = 0;
    for (const eco of this.ecoDunks) {
      eco.state = 'idle';
      eco.flightT = 0;
      eco.lidBounceAge = 99;
      eco.bottleMesh.visible = true;
      eco.bottleMesh.position.set(eco.bottlePos.x, 0.34, eco.bottlePos.z);
      eco.bottleMesh.rotation.set(0, 0, 0);
      eco.binLid.position.y = 1.12;
      eco.binLid.rotation.z = 0;
    }
  }

  public update(params: {
    dt: number;
    elapsedSec: number;
    playerPos: Vec2;
    jumpHeight: number;
    magnetActive: boolean;
    walkingPhase: boolean;
  }): ToyboxStepEvents {
    const { dt, elapsedSec, playerPos, jumpHeight, magnetActive, walkingPhase } = params;

    const events: ToyboxStepEvents = {
      scooterMounted: false,
      crossingButtonPressed: null,
      redCoinStarted: false,
      redCoinCollected: null,
      redCoinJackpot: false,
      redCoinExpired: false,
      redCoinActive: this.redCoinActive,
      redCoinCount: this.redCoinCollectedCount,
      redCoinTimeLeft: this.redCoinTimer,
      balloonPopped: null,
      balloonMaster: false,
      nearFetchDog: false,
      ecoDunked: null,
      ecoHero: false
    };

    // 1. Parked 3D Kick-Scooters
    for (const sc of this.parkedScooters) {
      if (sc.taken) continue;
      const pulse = 1 + Math.sin(elapsedSec * 4.5 + sc.pos.x) * 0.1;
      sc.halo.scale.set(pulse, pulse, 1);
      if (walkingPhase && !events.scooterMounted) {
        if (Math.hypot(playerPos.x - sc.pos.x, playerPos.z - sc.pos.z) < 1.35) {
          sc.taken = true;
          sc.group.visible = false;
          this.spawnBurst(new THREE.Vector3(sc.pos.x, 0.7, sc.pos.z), '#facc15', 22, 5.2);
          events.scooterMounted = true;
        }
      }
    }

    // 2. Iconic Sydney Yellow PB/5 Crossing Push-Buttons (auto-push when walking right up!)
    for (const post of this.crossingButtons) {
      if (!post.pressed) {
        post.ledMat.emissiveIntensity = 0.55 + Math.abs(Math.sin(elapsedSec * 4.5)) * 0.6;
        if (walkingPhase && !events.crossingButtonPressed) {
          if (Math.hypot(playerPos.x - post.pos.x, playerPos.z - post.pos.z) < 2.25) {
            events.crossingButtonPressed = this.pressButtonPost(post);
          }
        }
      }
    }

    // 3. Mario-Style Red Coin 15-Second Timed Challenge
    if (!this.redRingTriggered) {
      this.redRingGroup.rotation.z = elapsedSec * 2.2;
      if (walkingPhase) {
        if (Math.hypot(playerPos.x - RED_RING_POS.x, playerPos.z - RED_RING_POS.z) < 1.45) {
          this.redRingTriggered = true;
          this.redCoinActive = true;
          this.redCoinTimer = 15.0;
          this.redCoinCollectedCount = 0;
          this.redRingGroup.visible = false;
          this.spawnBurst(new THREE.Vector3(RED_RING_POS.x, 1.65, RED_RING_POS.z), '#ef4444', 24, 5.4);
          for (const rc of this.redCoins) {
            rc.collected = false;
            rc.mesh.visible = true;
          }
          events.redCoinStarted = true;
        }
      }
    }

    if (this.redCoinActive && walkingPhase) {
      this.redCoinTimer = Math.max(0, this.redCoinTimer - dt);
      const playerCenterY = jumpHeight + 0.95;

      for (const rc of this.redCoins) {
        if (rc.collected) continue;
        rc.mesh.rotation.y = elapsedSec * 3.8 + rc.pos.x;
        rc.mesh.position.y = rc.baseY + Math.sin(elapsedSec * 4 + rc.pos.x) * 0.14;

        // Allow Star Magnet / Super Fever to pull red coins gently too!
        if (magnetActive) {
          const dx = playerPos.x - rc.mesh.position.x;
          const dz = playerPos.z - rc.mesh.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 7.0 && d > 0.05) {
            rc.mesh.position.x += (dx / d) * Math.min(d, 14 * dt);
            rc.mesh.position.z += (dz / d) * Math.min(d, 14 * dt);
          }
        }

        const dist2D = Math.hypot(
          playerPos.x - rc.mesh.position.x,
          playerPos.z - rc.mesh.position.z
        );
        const yDiff = Math.abs(playerCenterY - rc.mesh.position.y);
        if (dist2D < 1.35 && yDiff < 1.25) {
          rc.collected = true;
          rc.mesh.visible = false;
          this.redCoinCollectedCount += 1;
          const burstPos = rc.mesh.position.clone();
          this.spawnBurst(burstPos, '#ef4444', 18, 5.0);
          events.redCoinCollected = {
            count: this.redCoinCollectedCount,
            total: this.redCoins.length,
            worldPos: burstPos
          };
          if (this.redCoinCollectedCount >= this.redCoins.length) {
            this.redCoinActive = false;
            events.redCoinJackpot = true;
            this.spawnBurst(burstPos, '#fde047', 26, 6.0);
            break;
          }
        }
      }

      if (this.redCoinActive && this.redCoinTimer <= 0) {
        this.redCoinActive = false;
        for (const rc of this.redCoins) {
          rc.mesh.visible = false;
        }
        events.redCoinExpired = true;
      }
    }

    events.redCoinActive = this.redCoinActive;
    events.redCoinCount = this.redCoinCollectedCount;
    events.redCoinTimeLeft = this.redCoinTimer;

    // 4. 6 Poppable Floating Party Balloons at Epping Oval!
    for (const b of this.balloons) {
      if (b.popped) continue;
      const curY = b.baseY + Math.sin(elapsedSec * 2.8 + b.pos.z * 0.4) * 0.16;
      b.group.position.y = curY;
      b.group.rotation.z = Math.sin(elapsedSec * 2.1 + b.pos.x) * 0.1;

      if (walkingPhase && !events.balloonPopped) {
        const dist2D = Math.hypot(playerPos.x - b.pos.x, playerPos.z - b.pos.z);
        const playerTopY = jumpHeight + 1.35;
        if (dist2D < 1.28 && Math.abs(playerTopY - curY) < 1.05) {
          b.popped = true;
          b.group.visible = false;
          this.balloonsPoppedCount += 1;
          const burstPos = new THREE.Vector3(b.pos.x, curY, b.pos.z);
          this.spawnBurst(burstPos, b.color, 20, 5.2);
          this.spawnBurst(burstPos, '#ffffff', 8, 3.6);
          events.balloonPopped = {
            count: this.balloonsPoppedCount,
            total: this.balloons.length,
            color: b.color,
            worldPos: burstPos
          };
          if (this.balloonsPoppedCount >= this.balloons.length) {
            events.balloonMaster = true;
          }
        }
      }
    }

    // 5. Interactive Friendly Park Dog "Play Fetch!"
    this.fetchDogTail.rotation.z =
      Math.sin(elapsedSec * (this.fetchState === 'idle' ? 9 : 18)) * 0.55;
    this.fetchOwnerArm.rotation.z =
      this.fetchState === 'idle'
        ? 0.25 + Math.sin(elapsedSec * 2.2) * 0.15
        : 2.3 + Math.sin(elapsedSec * 10) * 0.45;
    if (this.fetchState === 'idle') {
      this.fetchBallMarker.position.y = 1.55 + Math.sin(elapsedSec * 4.2) * 0.18;
      if (
        walkingPhase &&
        Math.hypot(playerPos.x - FETCH_SPOT_POS.x, playerPos.z - FETCH_SPOT_POS.z) <= 6.5
      ) {
        events.nearFetchDog = true;
      }
    } else if (this.fetchState === 'ball-flying') {
      this.fetchAnimT += dt / 0.85;
      const t = Math.min(1, this.fetchAnimT);
      const bx = THREE.MathUtils.lerp(FETCH_SPOT_POS.x, FETCH_LANDING_POS.x, t);
      const bz = THREE.MathUtils.lerp(FETCH_SPOT_POS.z, FETCH_LANDING_POS.z, t);
      const by = 1.1 * (1 - t) + 0.22 + Math.sin(t * Math.PI) * 5.2;
      this.fetchBallMesh.position.set(bx, by, bz);
      if (t >= 1) {
        this.fetchState = 'dog-chasing';
        this.fetchAnimT = 0;
        this.fetchDogGroup.rotation.y = Math.PI / 2; // Sprint East onto Epping Oval!
      }
    } else if (this.fetchState === 'dog-chasing') {
      this.fetchAnimT += dt / 1.05;
      const t = Math.min(1, this.fetchAnimT);
      const dx = THREE.MathUtils.lerp(FETCH_SPOT_POS.x, FETCH_LANDING_POS.x, t);
      const hop = Math.abs(Math.sin(t * Math.PI * 6)) * 0.35;
      this.fetchDogGroup.position.set(dx, hop, FETCH_SPOT_POS.z);
      if (t >= 1) {
        this.fetchState = 'dog-returning';
        this.fetchAnimT = 0;
        this.fetchDogGroup.rotation.y = -Math.PI / 2; // Trot proudly back with ball!
        this.spawnBurst(new THREE.Vector3(FETCH_LANDING_POS.x, 0.8, FETCH_LANDING_POS.z), '#bef264', 14, 4.0);
      }
    } else if (this.fetchState === 'dog-returning') {
      this.fetchAnimT += dt / 1.25;
      const t = Math.min(1, this.fetchAnimT);
      const dx = THREE.MathUtils.lerp(FETCH_LANDING_POS.x, FETCH_SPOT_POS.x, t);
      const hop = Math.abs(Math.sin(t * Math.PI * 6)) * 0.26;
      this.fetchDogGroup.position.set(dx, hop, FETCH_SPOT_POS.z);
      this.fetchBallMesh.position.set(dx - 0.62, hop + 0.52, FETCH_SPOT_POS.z);
      if (t >= 1) {
        this.fetchState = 'done';
        this.fetchDogGroup.position.set(FETCH_SPOT_POS.x, 0, FETCH_SPOT_POS.z);
        this.fetchBallMesh.visible = false;
        this.spawnBurst(new THREE.Vector3(FETCH_SPOT_POS.x, 1.1, FETCH_SPOT_POS.z), '#fde047', 18, 4.5);
      }
    }

    // 6. Epping Street "Eco Slam-Dunk!" (4 Recycling Tosses!)
    for (const eco of this.ecoDunks) {
      if (eco.lidBounceAge < 0.4) {
        eco.lidBounceAge += dt;
        const lt = Math.min(1, eco.lidBounceAge / 0.4);
        eco.binLid.position.y = 1.12 + Math.sin(lt * Math.PI) * 0.36;
        eco.binLid.rotation.z = Math.sin(lt * Math.PI) * 0.35;
      } else {
        eco.binLid.position.y = 1.12;
        eco.binLid.rotation.z = 0;
      }

      if (eco.state === 'idle') {
        eco.bottleMesh.rotation.y = elapsedSec * 2.6 + eco.bottlePos.x;
        eco.bottleMesh.position.y = 0.34 + Math.sin(elapsedSec * 4.0 + eco.bottlePos.z) * 0.08;
        if (walkingPhase && !events.ecoDunked) {
          if (Math.hypot(playerPos.x - eco.bottlePos.x, playerPos.z - eco.bottlePos.z) < 1.25) {
            eco.state = 'flying';
            eco.flightT = 0;
          }
        }
      } else if (eco.state === 'flying') {
        eco.flightT += dt / 0.55;
        const t = Math.min(1, eco.flightT);
        const bx = THREE.MathUtils.lerp(eco.bottlePos.x, eco.binPos.x, t);
        const bz = THREE.MathUtils.lerp(eco.bottlePos.z, eco.binPos.z, t);
        const by = THREE.MathUtils.lerp(0.38, 1.12, t) + Math.sin(t * Math.PI) * 2.55;
        eco.bottleMesh.position.set(bx, by, bz);
        eco.bottleMesh.rotation.x += dt * 13;
        eco.bottleMesh.rotation.z += dt * 10;
        if (t >= 1) {
          eco.state = 'dunked';
          eco.bottleMesh.visible = false;
          eco.lidBounceAge = 0;
          this.ecoDunkedCount += 1;
          const dunkPos = new THREE.Vector3(eco.binPos.x, 1.45, eco.binPos.z);
          this.spawnBurst(dunkPos, '#4ade80', 18, 4.8);
          this.spawnBurst(dunkPos, '#facc15', 10, 4.0);
          events.ecoDunked = {
            count: this.ecoDunkedCount,
            total: this.ecoDunks.length,
            worldPos: dunkPos
          };
          if (this.ecoDunkedCount >= this.ecoDunks.length) {
            events.ecoHero = true;
          }
        }
      }
    }

    // 7. Update Toybox particle bursts
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      b.vy -= 10.5 * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y = Math.max(0.08, b.mesh.position.y + b.vy * dt);
      b.mesh.position.z += b.vz * dt;
      b.mesh.rotation.x += dt * 6;
      b.mesh.rotation.y += dt * 7;
      const ratio = 1 - b.age / b.maxAge;
      b.mesh.scale.setScalar(ratio);
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
    }

    return events;
  }
}
