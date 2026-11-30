import * as THREE from 'three';
import { easeInOutCubic, SpringChain240Hz, squashStretch3D } from './animationMath';
import {
  GameplayExtrasManager,
  type ExtrasStepEvents
} from './gameplayExtras';
import {
  buildKickScooterMesh,
  ToyboxExtrasManager,
  type ToyboxStepEvents
} from './toyboxExtras';
import {
  CROSSINGS,
  HOME_FACING,
  HOME_SPAWN,
  ROUTE_WAYPOINTS,
  SCHOOL_GATE_POS,
  TRAFFIC_LANES
} from './mapData';
import {
  ALL_GLB_MODEL_KEYS,
  applyStudioEnvironment,
  GlbModelLibrary,
  type GlbCloneOptions,
  type GlbModelKey
} from './modelRegistry';
import { buildRichEppingScenery, type EppingSceneryController } from './scenery';
import { buildPerfectStreetsAndDriveways } from './streetGeometry';
import {
  createBrickTextures,
  createEucalyptusBarkTexture,
  createFlagTexture,
  createGrassTexture,
  createNswSchoolZone40Texture,
  createRoadLookTextTexture,
  createSignTexture,
  createTerracottaRoofTextures
} from './textures';
import type {
  ActiveQuestState,
  TrafficLaneDef,
  Vec2,
  VehicleTelemetry
} from './types';

export interface PlayerMotionVisuals {
  isMoving: boolean;
  isSprinting: boolean;
  turboOrBoostActive: boolean;
  superFeverActive: boolean;
  scooterActive: boolean;
  jumpHeight: number;
  doubleJumpFlipRad: number;
  squashY: number;
  shieldActive: boolean;
  starShieldActive: boolean;
  magnetActive: boolean;
  invulnActive: boolean;
  lookAnimT: number; // 0 = none, 0..1 = look right then left animation
}

export const WORLD_NPC_POSITIONS = {
  dad: { x: 65.4, z: 67.2 },
  lollipop: { x: 49.2, z: -133.2 },
  teacher: { x: 30.2, z: -133.2 }
} as const;

interface SimVehicle {
  id: string;
  lane: TrafficLaneDef;
  mesh: THREE.Group;
  wheels: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  isBus: boolean;
  posCoord: number;
  currentSpeed: number;
  braking: boolean;
  x: number;
  z: number;
  heading: number;
  halfLen: number;
  halfWidth: number;
}

interface DustPuff {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  vx: number;
  vy: number;
  vz: number;
}

interface ConfettiPiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
}

interface QuestBeacon {
  questId: string;
  group: THREE.Group;
  ring: THREE.Mesh;
  diamond: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  diamondMat: THREE.MeshStandardMaterial;
}

export class EppingWorld {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly extras: GameplayExtrasManager;
  public readonly toybox: ToyboxExtrasManager;

  private readonly sun: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly playerGroup: THREE.Group;
  private readonly playerRig: THREE.Group;
  private readonly schoolHatSlot: THREE.Group;
  private readonly shieldDome: THREE.Mesh;
  private readonly shieldDomeMat: THREE.MeshStandardMaterial;
  private readonly orbitStarsGroup: THREE.Group;
  private readonly magnetRing: THREE.Mesh;
  private readonly feverAuraRing: THREE.Mesh;
  private readonly feverAuraMat: THREE.MeshBasicMaterial;
  private readonly mountedScooter: THREE.Group;
  private readonly scooterFrontWheel: THREE.Mesh;
  private readonly scooterRearWheel: THREE.Mesh;
  private prevPlayerHeading = HOME_FACING;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly backpack: THREE.Mesh;

  // Disney 12 240Hz Spring Follow-Through for backpack bob
  private readonly backpackSpring = new SpringChain240Hz(2, {
    naturalFreqHz: 4.5,
    dampingRatio: 0.22,
    restOffsetX: 0,
    restOffsetY: 0
  });

  // G'day sound-wave ring, double-jump air puff ring, micro camera shake & NPC wave timers
  private readonly gdayRing: THREE.Mesh;
  private gdayRingAge = 99;
  private readonly doubleJumpRing: THREE.Mesh;
  private doubleJumpRingAge = 99;
  private dadWaveBoost = 0;
  private teacherWaveBoost = 0;
  private lollipopWaveBoost = 0;
  private currentFov = 42;
  private shakeTimer = 0;
  private shakeDuration = 0.2;
  private shakeIntensity = 0;

  private readonly dadArm: THREE.Group;
  private readonly teacherArm: THREE.Group;
  private readonly lollipopArm: THREE.Group;
  private readonly magpieGroup: THREE.Group;
  private readonly magpieLeftWing: THREE.Mesh;
  private readonly magpieRightWing: THREE.Mesh;
  private readonly metroTrain: THREE.Group;
  private readonly clouds: THREE.Group[] = [];
  private readonly swayingGums: THREE.Group[] = [];
  private readonly flashingBeacons: THREE.MeshStandardMaterial[] = [];
  private readonly wigWagLeft: THREE.MeshStandardMaterial[] = [];
  private readonly wigWagRight: THREE.MeshStandardMaterial[] = [];
  private readonly reverseLightMats: THREE.MeshStandardMaterial[] = [];
  private reversingCarGroup: THREE.Group | null = null;
  private scenery: EppingSceneryController | null = null;
  private readonly glbLib = new GlbModelLibrary();
  private houseCounter = 0;
  private glbKidBones: {
    leftLeg?: THREE.Object3D;
    rightLeg?: THREE.Object3D;
    leftArm?: THREE.Object3D;
    rightArm?: THREE.Object3D;
  } = {};
  private readonly flagMeshes: THREE.Mesh[] = [];
  private readonly routeChevrons: { mesh: THREE.Mesh; phase: number }[] = [];
  private readonly questBeacons: QuestBeacon[] = [];
  private readonly vehicles: SimVehicle[] = [];

  private readonly petalPoints: THREE.Points;
  private readonly petalBasePositions: Float32Array;
  private readonly dustPuffs: DustPuff[] = [];
  private readonly confetti: ConfettiPiece[] = [];
  private confettiActive = false;

  private readonly clickMarker: THREE.Mesh;
  private clickMarkerAge = 99;

  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private readonly cameraTarget = new THREE.Vector3(HOME_SPAWN.x, 0, HOME_SPAWN.z);
  private cameraZoom = 1.0;

  public trainZ = 10;
  private walkCycle = 0;
  private dustCooldown = 0;
  private elapsedSec = 0;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#d7ecff', 0.0028);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 480);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);
    applyStudioEnvironment(this.renderer, this.scene);

    // 1. Lighting & Player-Tracking 2048x2048 Soft Directional Sun
    this.hemiLight = new THREE.HemisphereLight('#bfe4ff', '#6a8e54', 0.82);
    this.scene.add(this.hemiLight);

    this.sun = new THREE.DirectionalLight('#fff5db', 1.65);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 5;
    this.sun.shadow.camera.far = 160;
    const d = 46;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // 2. Sky Dome & Clouds
    this.buildSkyDome();
    this.buildClouds();

    // 3. Ground, Roads, Footpaths, Crossings & Route Chevrons
    this.buildTerrainAndStreets();
    this.buildCrossings();
    this.buildRouteChevrons();
    this.scenery = buildRichEppingScenery(this.scene);

    // 4. Epping NSW 2121 Landmarks
    this.dadArm = this.buildHomeAndOxfordResidential();
    this.buildOxfordShopsAndLibrary();
    this.metroTrain = this.buildEppingStationRail();
    this.metroTrain.userData.glbSwap = { key: '__TRAIN_CONSIST__' };
    this.buildPembrokePlazaAndJacarandas();
    const magpie = this.buildEppingOvalAndDevlinsCreek();
    this.magpieGroup = magpie.group;
    this.magpieLeftWing = magpie.leftWing;
    this.magpieRightWing = magpie.rightWing;
    const schoolActors = this.buildNorfolkSchoolZoneAndSchool();
    this.teacherArm = schoolActors.teacherArm;
    this.lollipopArm = schoolActors.lollipopArm;
    this.buildStreetSigns();

    // 5. Floating Purple Jacaranda Petals
    const petals = this.buildJacarandaPetals();
    this.petalPoints = petals.points;
    this.petalBasePositions = petals.basePositions;

    // 6. Live Traffic Vehicles
    this.buildTrafficVehicles();

    // 7. Player Avatar (nested playerRig for squashStretch3D, classic school hat, shield dome, orbiting stars & magnet ring)
    const playerParts = this.buildPlayerAvatar();
    this.playerGroup = playerParts.group;
    this.playerRig = playerParts.rig;
    this.schoolHatSlot = playerParts.schoolHatSlot;
    this.shieldDome = playerParts.shieldDome;
    this.shieldDomeMat = playerParts.shieldDomeMat;
    this.orbitStarsGroup = playerParts.orbitStarsGroup;
    this.magnetRing = playerParts.magnetRing;
    this.feverAuraRing = playerParts.feverAuraRing;
    this.feverAuraMat = playerParts.feverAuraMat;
    this.mountedScooter = playerParts.mountedScooter;
    this.scooterFrontWheel = playerParts.scooterFrontWheel;
    this.scooterRearWheel = playerParts.scooterRearWheel;
    this.playerRig.userData.glbSwap = {
      key: 'char-kid',
      opts: { targetHeight: 1.85 },
      isPlayerKid: true
    };
    this.leftLeg = playerParts.leftLeg;
    this.rightLeg = playerParts.rightLeg;
    this.leftArm = playerParts.leftArm;
    this.rightArm = playerParts.rightArm;
    this.backpack = playerParts.backpack;

    // 7.5 Live Mario & Sonic Street Gameplay Extras + v2.3 Playable Toy-Box Extras
    this.extras = new GameplayExtrasManager(this.scene);
    this.toybox = new ToyboxExtrasManager(this.scene);

    // 7.6 Expanding Golden G'day Sound-Wave Ring & Double-Jump Cloud Air-Puff Ring
    const gdayGeo = new THREE.RingGeometry(0.45, 0.72, 32);
    gdayGeo.rotateX(-Math.PI / 2);
    const gdayMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.gdayRing = new THREE.Mesh(gdayGeo, gdayMat);
    this.gdayRing.position.y = 0.22;
    this.gdayRing.visible = false;
    this.scene.add(this.gdayRing);

    const djGeo = new THREE.RingGeometry(0.28, 0.72, 24);
    djGeo.rotateX(-Math.PI / 2);
    const djMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.doubleJumpRing = new THREE.Mesh(djGeo, djMat);
    this.doubleJumpRing.visible = false;
    this.scene.add(this.doubleJumpRing);

    this.setPlayerTransform(
      HOME_SPAWN,
      HOME_FACING,
      {
        isMoving: false,
        isSprinting: false,
        turboOrBoostActive: false,
        superFeverActive: false,
        scooterActive: false,
        jumpHeight: 0,
        doubleJumpFlipRad: 0,
        squashY: 1,
        shieldActive: false,
        starShieldActive: false,
        magnetActive: false,
        invulnActive: false,
        lookAnimT: 0
      },
      0
    );

    // 8. Click-to-Walk Ground Ring Marker
    const ringGeo = new THREE.RingGeometry(0.42, 0.72, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    });
    this.clickMarker = new THREE.Mesh(ringGeo, ringMat);
    this.clickMarker.position.y = 0.08;
    this.scene.add(this.clickMarker);

    this.snapCameraTo(HOME_SPAWN);
    this.upgradeSceneTextureSharpness();
    window.addEventListener('resize', this.handleResize);
    void this.hydrateGlbModels();
  }

  private upgradeSceneTextureSharpness(): void {
    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
          if (m.map) {
            m.map.anisotropy = maxAniso;
            m.map.needsUpdate = true;
          }
          if (m instanceof THREE.MeshStandardMaterial && m.bumpMap) {
            m.bumpMap.anisotropy = maxAniso;
            m.bumpMap.needsUpdate = true;
          }
        }
      }
    });
  }

  private async hydrateGlbModels(): Promise<void> {
    await this.glbLib.preloadKeys([...ALL_GLB_MODEL_KEYS]);

    // 1. Upgrade all tagged buildings, towers, houses, shops, trees & NPCs across scene & scenery
    const swapTargets: THREE.Group[] = [];
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Group && obj.userData.glbSwap) {
        swapTargets.push(obj);
      }
    });

    for (const grp of swapTargets) {
      const spec = grp.userData.glbSwap as {
        key: GlbModelKey | '__TRAIN_CONSIST__';
        opts?: GlbCloneOptions;
        addSchoolHat?: boolean;
        isPlayerKid?: boolean;
      };
      if (spec.key === '__TRAIN_CONSIST__') {
        const train = this.glbLib.buildTrainConsist(9.5);
        if (train) {
          for (const child of [...grp.children]) {
            child.visible = false;
          }
          grp.add(train);
        }
        continue;
      }
      this.glbLib.replaceGroupVisuals(grp, spec.key, spec.opts, true);
      if (spec.isPlayerKid) {
        this.schoolHatSlot.position.set(0, 1.72, 0);
        this.schoolHatSlot.scale.setScalar(1.45);
        this.glbKidBones = {
          leftLeg: grp.getObjectByName('leg-left') ?? undefined,
          rightLeg: grp.getObjectByName('leg-right') ?? undefined,
          leftArm: grp.getObjectByName('arm-left') ?? undefined,
          rightArm: grp.getObjectByName('arm-right') ?? undefined
        };
      } else if (spec.addSchoolHat) {
        const hat = this.glbLib.buildBroadBrimHat();
        grp.add(hat);
      }
    }

    // 2. Upgrade live traffic cars & buses (keeping glowing red brake lights!)
    const carModelKeys: GlbModelKey[] = [
      'car-sedan',
      'car-suv',
      'car-sports',
      'car-suv-lux',
      'car-van',
      'car-taxi'
    ];
    this.vehicles.forEach((v, idx) => {
      for (const bl of v.brakeLights) {
        bl.userData.keepWithGlb = true;
      }
      const key: GlbModelKey = v.isBus
        ? 'car-bus'
        : carModelKeys[idx % carModelKeys.length];
      this.glbLib.replaceGroupVisuals(
        v.mesh,
        key,
        {
          targetLength: v.isBus ? 8.4 : 4.35,
          rotY: 0
        },
        true
      );
    });

    // 3. Upgrade the reversing driveway ute (keeping flashing white reverse lights!)
    if (this.reversingCarGroup) {
      this.reversingCarGroup.traverse((child) => {
        if (child instanceof THREE.Mesh && this.reverseLightMats.includes(child.material as THREE.MeshStandardMaterial)) {
          child.userData.keepWithGlb = true;
        }
      });
      this.glbLib.replaceGroupVisuals(
        this.reversingCarGroup,
        'car-ute',
        { targetLength: 4.5, rotY: Math.PI },
        true
      );
    }
  }

  private readonly handleResize = (): void => {
    const parent = this.renderer.domElement.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public adjustZoom(delta: number): void {
    this.cameraZoom = Math.max(0.76, Math.min(1.38, this.cameraZoom + delta));
  }

  public screenToGround(clientX: number, clientY: number): Vec2 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      return { x: hit.x, z: hit.z };
    }
    return null;
  }

  public showClickRipple(pos: Vec2): void {
    this.clickMarker.position.set(pos.x, 0.09, pos.z);
    this.clickMarkerAge = 0;
  }

  public snapCameraTo(pos: Vec2): void {
    this.cameraTarget.set(pos.x, 0, pos.z);
    this.updateCameraAndSun(pos, HOME_FACING, 1);
  }

  public syncQuestBeacons(quests: ActiveQuestState[]): void {
    for (const b of this.questBeacons) {
      this.scene.remove(b.group);
    }
    this.questBeacons.length = 0;

    for (const q of quests) {
      const group = new THREE.Group();
      group.position.set(q.scenario.triggerPos.x, 0, q.scenario.triggerPos.z);

      const ringMat = new THREE.MeshStandardMaterial({
        color: q.completed ? '#22c55e' : '#facc15',
        emissive: q.completed ? '#15803d' : '#b45309',
        emissiveIntensity: 0.55,
        roughness: 0.3
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.11, 12, 32), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.14;
      group.add(ring);

      const diamondMat = new THREE.MeshStandardMaterial({
        color: q.completed ? '#4ade80' : '#fde047',
        emissive: q.completed ? '#16a34a' : '#d97706',
        emissiveIntensity: 0.6,
        roughness: 0.25,
        metalness: 0.2
      });
      const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), diamondMat);
      diamond.position.y = 2.6;
      diamond.castShadow = true;
      group.add(diamond);

      this.scene.add(group);
      this.questBeacons.push({
        questId: q.scenario.id,
        group,
        ring,
        diamond,
        ringMat,
        diamondMat
      });
    }
  }

  public markQuestBeaconComplete(questId: string): void {
    const b = this.questBeacons.find((item) => item.questId === questId);
    if (!b) return;
    b.ringMat.color.set('#22c55e');
    b.ringMat.emissive.set('#15803d');
    b.diamondMat.color.set('#4ade80');
    b.diamondMat.emissive.set('#16a34a');
    b.diamond.scale.setScalar(0.65);
  }

  public triggerVictoryConfetti(): void {
    this.clearConfetti();
    this.confettiActive = true;
    const colors = ['#facc15', '#38bdf8', '#f43f5e', '#4ade80', '#a855f7', '#fb923c'];
    const geo = new THREE.PlaneGeometry(0.32, 0.18);

    for (let i = 0; i < 110; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        SCHOOL_GATE_POS.x + (Math.random() - 0.5) * 6,
        2.5 + Math.random() * 4,
        SCHOOL_GATE_POS.z + (Math.random() - 0.5) * 6
      );
      this.scene.add(mesh);
      this.confetti.push({
        mesh,
        vx: (Math.random() - 0.5) * 6.5,
        vy: 3.5 + Math.random() * 5.5,
        vz: (Math.random() - 0.5) * 6.5,
        rx: (Math.random() - 0.5) * 9,
        ry: (Math.random() - 0.5) * 9
      });
    }
  }

  public clearConfetti(): void {
    this.confettiActive = false;
    for (const c of this.confetti) {
      this.scene.remove(c.mesh);
    }
    this.confetti.length = 0;
  }

  public triggerGdayRing(pos: Vec2): void {
    this.gdayRing.position.set(pos.x, 0.22, pos.z);
    this.gdayRing.visible = true;
    this.gdayRingAge = 0;
  }

  public spawnDoubleJumpPuff(pos: Vec2, jumpHeight: number): void {
    this.doubleJumpRing.position.set(pos.x, jumpHeight + 0.15, pos.z);
    this.doubleJumpRing.visible = true;
    this.doubleJumpRingAge = 0;
    this.extras.spawnBurst(new THREE.Vector3(pos.x, jumpHeight + 0.2, pos.z), '#ffffff', 10, 3.2);
  }

  public triggerCameraShake(intensity = 0.28, duration = 0.2): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(0.08, duration);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  public triggerSuperGateFireworks(): void {
    const colors = ['#facc15', '#f472b6', '#38bdf8', '#4ade80', '#c084fc'];
    colors.forEach((hex, idx) => {
      this.extras.spawnBurst(
        new THREE.Vector3(
          SCHOOL_GATE_POS.x + (idx - 2) * 1.4,
          3.4 + (idx % 2) * 1.2,
          SCHOOL_GATE_POS.z
        ),
        hex,
        24,
        6.2
      );
    });
  }

  public boostNpcWave(npc: 'dad' | 'lollipop' | 'teacher'): void {
    if (npc === 'dad') this.dadWaveBoost = 2.6;
    else if (npc === 'lollipop') this.lollipopWaveBoost = 2.6;
    else this.teacherWaveBoost = 2.6;
  }

  public tauntMagpie(playerPos: Vec2): boolean {
    return this.extras.triggerTauntedSwoop(playerPos, this.magpieGroup);
  }

  public projectWorldToScreen(worldPos: THREE.Vector3): { x: number; y: number } {
    const v = worldPos.clone().project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height
    };
  }

  public setPlayerTransform(
    pos: Vec2,
    heading: number,
    motion: PlayerMotionVisuals,
    dt: number
  ): void {
    const {
      isMoving,
      isSprinting,
      turboOrBoostActive,
      superFeverActive,
      scooterActive,
      jumpHeight,
      doubleJumpFlipRad,
      squashY,
      shieldActive,
      starShieldActive,
      magnetActive,
      invulnActive,
      lookAnimT
    } = motion;

    this.playerGroup.position.set(pos.x, 0, pos.z);

    // Smooth Look-Right-Then-Left check yaw swing (Disney easeInOutCubic)
    let lookYawOffset = 0;
    if (lookAnimT > 0 && lookAnimT < 1) {
      if (lookAnimT < 0.35) {
        lookYawOffset = -0.78 * easeInOutCubic(lookAnimT / 0.35);
      } else if (lookAnimT < 0.75) {
        lookYawOffset = -0.78 + 1.56 * easeInOutCubic((lookAnimT - 0.35) / 0.4);
      } else {
        lookYawOffset = 0.78 * (1 - easeInOutCubic((lookAnimT - 0.75) / 0.25));
      }
    }
    this.playerGroup.rotation.y = heading + lookYawOffset;

    // Disney 12 Volume-Preserving 3D Squash & Stretch (sx = sz = 1 / sqrt(sy))
    const targetSy = shieldActive ? Math.min(squashY, 0.76) : squashY;
    const sc = squashStretch3D(targetSy);
    this.playerRig.scale.set(sc.sx, sc.sy, sc.sz);

    // Sprint / Turbo forward pitch lean + Mario Double-Jump 360° Somersault Flip!
    const desiredPitch =
      doubleJumpFlipRad > 0.001
        ? doubleJumpFlipRad
        : isMoving && (isSprinting || turboOrBoostActive || superFeverActive)
          ? 0.18
          : 0;
    if (doubleJumpFlipRad > 0.001) {
      this.playerRig.rotation.x = desiredPitch;
    } else {
      this.playerRig.rotation.x += (desiredPitch - this.playerRig.rotation.x) * Math.min(1, dt * 12);
    }

    // Translucent golden Hat Shield Dome above hat
    this.shieldDome.visible = shieldActive;
    if (shieldActive) {
      const pulse = 1 + Math.sin(this.elapsedSec * 16) * 0.04;
      this.shieldDome.scale.set(pulse, pulse, pulse);
      this.shieldDomeMat.opacity = 0.36 + Math.sin(this.elapsedSec * 12) * 0.08;
    }

    // Orbiting Star Shield (3 glowing golden stars orbiting player — also shown in Super Fever!)
    this.orbitStarsGroup.visible = starShieldActive || superFeverActive;
    if (starShieldActive || superFeverActive) {
      this.orbitStarsGroup.rotation.y = this.elapsedSec * (superFeverActive ? 7.5 : 4.8);
      this.orbitStarsGroup.position.y = 1.15 + Math.sin(this.elapsedSec * 6) * 0.12;
    }

    // Star Magnet glowing magenta/gold ring around player!
    this.magnetRing.visible = magnetActive && !superFeverActive;
    if (magnetActive && !superFeverActive) {
      const mScale = 1 + Math.sin(this.elapsedSec * 9) * 0.12;
      this.magnetRing.scale.set(mScale, mScale, 1);
      this.magnetRing.rotation.z = this.elapsedSec * 3.5;
    }

    // SUPER FEVER MODE pulsing rainbow aura ring!
    this.feverAuraRing.visible = superFeverActive;
    if (superFeverActive) {
      const hue = (this.elapsedSec * 1.4) % 1;
      this.feverAuraMat.color.setHSL(hue, 0.95, 0.62);
      const fScale = 1.05 + Math.sin(this.elapsedSec * 14) * 0.14;
      this.feverAuraRing.scale.set(fScale, fScale, 1);
      this.feverAuraRing.rotation.z = -this.elapsedSec * 4.5;
    }

    // Mounted 3D Kick-Scooter under feet with spinning wheels & subtle carving tilt!
    this.mountedScooter.visible = scooterActive;
    let turnDiff = heading - this.prevPlayerHeading;
    while (turnDiff > Math.PI) turnDiff -= Math.PI * 2;
    while (turnDiff < -Math.PI) turnDiff += Math.PI * 2;
    this.prevPlayerHeading = heading;
    const desiredRoll = scooterActive && isMoving ? THREE.MathUtils.clamp(-turnDiff * 2.2, -0.24, 0.24) : 0;
    this.playerRig.rotation.z += (desiredRoll - this.playerRig.rotation.z) * Math.min(1, dt * 10);
    if (scooterActive && isMoving) {
      const wheelSpin = dt * 22;
      this.scooterFrontWheel.rotation.x += wheelSpin;
      this.scooterRearWheel.rotation.x += wheelSpin;
    }

    // Invulnerability blink feedback after hit / kerb continue
    this.playerRig.visible = !invulnActive || Math.floor(this.elapsedSec * 14) % 2 === 0;

    // 240Hz Spring Follow-Through for backpack bob
    const strideBob = isMoving && jumpHeight < 0.05 ? Math.abs(Math.sin(this.walkCycle)) * 0.08 : 0;
    this.backpackSpring.step(0, strideBob + jumpHeight * 0.18, dt);
    const bpOffset = this.backpackSpring.nodes[1]?.y ?? 0;

    if (isMoving) {
      const cycleRate = superFeverActive || turboOrBoostActive ? 20.5 : isSprinting ? 16.5 : 11.5;
      this.walkCycle += dt * cycleRate;
      const amp = scooterActive
        ? 0.08
        : jumpHeight > 0.08
          ? 0.32
          : superFeverActive || turboOrBoostActive || isSprinting
            ? 0.82
            : 0.62;
      const swing = Math.sin(this.walkCycle) * amp;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = scooterActive ? -0.65 : -swing * 0.78;
      this.rightArm.rotation.x = scooterActive ? -0.65 : swing * 0.78;
      if (this.glbKidBones.leftLeg) this.glbKidBones.leftLeg.rotation.x = swing * 0.85;
      if (this.glbKidBones.rightLeg) this.glbKidBones.rightLeg.rotation.x = -swing * 0.85;
      if (this.glbKidBones.leftArm) {
        this.glbKidBones.leftArm.rotation.x = scooterActive ? -0.55 : -swing * 0.65;
      }
      if (this.glbKidBones.rightArm) {
        this.glbKidBones.rightArm.rotation.x = scooterActive ? -0.55 : swing * 0.65;
      }
      this.backpack.position.y = 1.24 + bpOffset * 0.75;
      this.playerRig.position.y =
        jumpHeight +
        (scooterActive ? 0.14 : jumpHeight < 0.05 ? Math.abs(Math.sin(this.walkCycle)) * 0.07 : 0);

      if (jumpHeight < 0.08 || turboOrBoostActive || superFeverActive || scooterActive) {
        this.dustCooldown -= dt;
        if (this.dustCooldown <= 0) {
          this.dustCooldown = superFeverActive
            ? 0.05
            : turboOrBoostActive || scooterActive
              ? 0.075
              : isSprinting
                ? 0.11
                : 0.22;
          this.spawnDustPuff(
            pos,
            superFeverActive
              ? 'rainbow'
              : turboOrBoostActive || scooterActive
                ? 'turbo'
                : isSprinting
                  ? 'gold'
                  : 'normal',
            jumpHeight
          );
        }
      }
    } else {
      this.leftLeg.rotation.x *= 0.82;
      this.rightLeg.rotation.x *= 0.82;
      this.leftArm.rotation.x *= 0.82;
      this.rightArm.rotation.x *= 0.82;
      if (this.glbKidBones.leftLeg) this.glbKidBones.leftLeg.rotation.x *= 0.82;
      if (this.glbKidBones.rightLeg) this.glbKidBones.rightLeg.rotation.x *= 0.82;
      if (this.glbKidBones.leftArm) this.glbKidBones.leftArm.rotation.x *= 0.82;
      if (this.glbKidBones.rightArm) this.glbKidBones.rightArm.rotation.x *= 0.82;
      this.backpack.position.y = 1.24 + bpOffset * 0.5;
      this.playerRig.position.y = jumpHeight;
    }
  }

  public update(
    dt: number,
    playerPos: Vec2,
    playerHeading: number,
    simulateTraffic: boolean,
    extrasCtx?: {
      jumpHeight: number;
      shieldActive: boolean;
      starShieldActive: boolean;
      magnetActive: boolean;
      superFeverActive: boolean;
      boostFovActive: boolean;
      invulnActive: boolean;
      walkingPhase: boolean;
    }
  ): {
    vehicles: VehicleTelemetry[];
    hitByVehicle: boolean;
    activeCrossingId: string | null;
    extrasEvents: ExtrasStepEvents;
    toyboxEvents: ToyboxStepEvents;
  } {
    this.elapsedSec += dt;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) this.shakeIntensity = 0;
    }

    // 1. Update camera (with smooth Sonic Boost / Fever FOV kick 42 -> 46 -> 42!) & shadow frustum
    const desiredFov = extrasCtx?.boostFovActive
      ? 46.5
      : extrasCtx?.superFeverActive
        ? 45.2
        : 42.0;
    if (Math.abs(this.currentFov - desiredFov) > 0.02) {
      this.currentFov += (desiredFov - this.currentFov) * Math.min(1, dt * 8.5);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
    this.updateCameraAndSun(playerPos, playerHeading, Math.min(1, dt * 4.5));

    // 2. Animate clouds
    for (let i = 0; i < this.clouds.length; i += 1) {
      const c = this.clouds[i];
      c.position.x += dt * (1.2 + (i % 3) * 0.45);
      if (c.position.x > 160) c.position.x = -120;
    }

    // 3. Animate Sydney Metro train on Epping Station corridor (x = -26)
    this.trainZ -= dt * 20;
    if (this.trainZ < -180) this.trainZ = 120;
    this.metroTrain.position.z = this.trainZ;

    // 4. Animate waving Dad, Teacher, Lollipop Supervisor (faster when G'day! boosted!) & Magpie
    if (this.dadWaveBoost > 0) this.dadWaveBoost = Math.max(0, this.dadWaveBoost - dt);
    if (this.teacherWaveBoost > 0) this.teacherWaveBoost = Math.max(0, this.teacherWaveBoost - dt);
    if (this.lollipopWaveBoost > 0) this.lollipopWaveBoost = Math.max(0, this.lollipopWaveBoost - dt);

    const dadFreq = this.dadWaveBoost > 0 ? 13.5 : 5.2;
    const teacherFreq = this.teacherWaveBoost > 0 ? 13.5 : 5.8;
    const lollipopFreq = this.lollipopWaveBoost > 0 ? 9.5 : 3.1;
    this.dadArm.rotation.z = 2.4 + Math.sin(this.elapsedSec * dadFreq) * (this.dadWaveBoost > 0 ? 0.65 : 0.42);
    this.teacherArm.rotation.z =
      2.4 + Math.sin(this.elapsedSec * teacherFreq + 1.0) * (this.teacherWaveBoost > 0 ? 0.65 : 0.44);
    this.lollipopArm.rotation.z =
      1.65 + Math.sin(this.elapsedSec * lollipopFreq) * (this.lollipopWaveBoost > 0 ? 0.48 : 0.25);

    // Update Gameplay Extras (Stars, Gems, ? Blocks, Springs, Rings, Boost Pads, Obstacles, Puddles, Photos, Magpie)
    const extrasEvents = this.extras.update({
      dt,
      elapsedSec: this.elapsedSec,
      playerPos,
      jumpHeight: extrasCtx?.jumpHeight ?? 0,
      shieldActive: extrasCtx?.shieldActive ?? false,
      starShieldActive: extrasCtx?.starShieldActive ?? false,
      magnetActive: extrasCtx?.magnetActive ?? false,
      superFeverActive: extrasCtx?.superFeverActive ?? false,
      invulnActive: extrasCtx?.invulnActive ?? false,
      walkingPhase: extrasCtx?.walkingPhase ?? false,
      cameraPosition: this.camera.position,
      magpieGroup: this.magpieGroup
    });

    // Update v2.3 Playable Toy-Box Extras (Scooters, PB/5 Buttons, Red Coins, Balloons, Fetch Dog, Eco Dunk!)
    const toyboxEvents = this.toybox.update({
      dt,
      elapsedSec: this.elapsedSec,
      playerPos,
      jumpHeight: extrasCtx?.jumpHeight ?? 0,
      magnetActive: Boolean(extrasCtx?.magnetActive || extrasCtx?.superFeverActive),
      walkingPhase: extrasCtx?.walkingPhase ?? false
    });

    if (!this.extras.isMagpieOverridingPosition()) {
      const magAngle = this.elapsedSec * 1.15;
      this.magpieGroup.position.set(
        52 + Math.cos(magAngle) * 10.5,
        6.6 + Math.sin(this.elapsedSec * 2.4) * 1.1,
        -52 + Math.sin(magAngle) * 13.5
      );
      this.magpieGroup.rotation.y = -magAngle;
    }
    const flap = Math.sin(this.elapsedSec * (this.extras.isMagpieOverridingPosition() ? 22 : 14)) * 0.58;
    this.magpieLeftWing.rotation.z = flap;
    this.magpieRightWing.rotation.z = -flap;

    // 5. Sway eucalyptus gum trees
    for (let i = 0; i < this.swayingGums.length; i += 1) {
      this.swayingGums[i].rotation.z =
        Math.sin(this.elapsedSec * 1.3 + i * 0.9) * 0.032;
    }

    // 6. Wave flags at Epping Public School
    for (let i = 0; i < this.flagMeshes.length; i += 1) {
      this.flagMeshes[i].rotation.y =
        Math.sin(this.elapsedSec * 3.8 + i) * 0.16;
    }

    // 7. Flash amber Belisha beacons, NSW 40 km/h wig-wag lights & driveway ute reverse lights
    const flashOn = Math.sin(this.elapsedSec * 8.5) > 0;
    for (const m of this.flashingBeacons) {
      m.emissiveIntensity = flashOn ? 1.5 : 0.2;
    }
    for (const m of this.wigWagLeft) {
      m.emissiveIntensity = flashOn ? 1.7 : 0.1;
    }
    for (const m of this.wigWagRight) {
      m.emissiveIntensity = flashOn ? 0.1 : 1.7;
    }
    for (const m of this.reverseLightMats) {
      m.emissiveIntensity = Math.sin(this.elapsedSec * 10) > 0 ? 1.6 : 0.55;
    }
    if (this.reversingCarGroup) {
      this.reversingCarGroup.position.z = 67.5 - Math.sin(this.elapsedSec * 1.45) * 0.42;
    }
    if (this.scenery) {
      this.scenery.update(this.elapsedSec, dt);
    }

    // 8. Pulse golden route guide chevrons sequentially
    for (const ch of this.routeChevrons) {
      const wave = 0.45 + 0.55 * Math.sin(this.elapsedSec * 4.2 - ch.phase);
      const mat = ch.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.25 + wave * 0.58;
    }

    // 9. Animate Quest Beacons
    for (const b of this.questBeacons) {
      b.diamond.rotation.y += dt * 2.1;
      b.diamond.position.y = 2.55 + Math.sin(this.elapsedSec * 3.2 + b.group.position.x) * 0.24;
      const pulse = 1 + Math.sin(this.elapsedSec * 4.0) * 0.07;
      b.ring.scale.set(pulse, pulse, 1);
    }

    // 10. Drift purple Jacaranda petals gently downward
    const pAttr = this.petalPoints.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    for (let i = 0; i < pAttr.count; i += 1) {
      const bx = this.petalBasePositions[i * 3];
      const by = this.petalBasePositions[i * 3 + 1];
      const bz = this.petalBasePositions[i * 3 + 2];
      let y = by - ((this.elapsedSec * 0.95 + i * 0.37) % 10.5);
      if (y < 0.2) y += 10.5;
      pAttr.setXYZ(
        i,
        bx + Math.sin(this.elapsedSec * 1.4 + i) * 1.2,
        y,
        bz + Math.cos(this.elapsedSec * 1.1 + i * 0.7) * 1.2
      );
    }
    pAttr.needsUpdate = true;

    // 11. Click ripple & dust puffs & confetti
    this.updateParticles(dt);

    // 12. Check active crossing & update Australian Left-Hand Drive traffic
    const activeCrossingId = this.findPlayerCrossingApproach(playerPos);
    let hitByVehicle = false;
    const telemetry: VehicleTelemetry[] = [];

    for (const v of this.vehicles) {
      if (simulateTraffic) {
        this.stepVehicle(v, dt, activeCrossingId);
      }

      // Collision check ONLY when player is actively walking on an open roadway hazard box
      if (simulateTraffic && v.currentSpeed > 1.2) {
        const dx = Math.abs(playerPos.x - v.x);
        const dz = Math.abs(playerPos.z - v.z);
        const hitX = v.lane.axis === 'NS' ? v.halfWidth + 0.42 : v.halfLen + 0.35;
        const hitZ = v.lane.axis === 'NS' ? v.halfLen + 0.35 : v.halfWidth + 0.42;
        if (dx < hitX && dz < hitZ) {
          hitByVehicle = true;
        }
      }

      telemetry.push({
        id: v.id,
        x: v.x,
        z: v.z,
        heading: v.heading,
        isBus: v.isBus,
        braking: v.braking,
        speed: v.currentSpeed
      });
    }

    this.renderer.render(this.scene, this.camera);
    return { vehicles: telemetry, hitByVehicle, activeCrossingId, extrasEvents, toyboxEvents };
  }

  private findPlayerCrossingApproach(pos: Vec2): string | null {
    for (const c of CROSSINGS) {
      const b = c.approachBox;
      if (pos.x >= b.minX && pos.x <= b.maxX && pos.z >= b.minZ && pos.z <= b.maxZ) {
        return c.id;
      }
    }
    return null;
  }

  private stepVehicle(v: SimVehicle, dt: number, activeCrossingId: string | null): void {
    const lane = v.lane;
    let shouldYield = false;

    // Zebra & Supervised School Crossings: smoothly decelerate & come to a COMPLETE STOP before stop line!
    if (
      lane.yieldCrossingId &&
      lane.stopLineCoord !== undefined &&
      activeCrossingId === lane.yieldCrossingId
    ) {
      const distToStop = (lane.stopLineCoord - v.posCoord) * lane.direction;
      if (distToStop > -1.0 && distToStop < 16.5) {
        shouldYield = true;
      }
    }

    // Avoid bunching into the car ahead in the same lane
    for (const other of this.vehicles) {
      if (other === v || other.lane.id !== lane.id) continue;
      const gap = (other.posCoord - v.posCoord) * lane.direction;
      if (gap > 0 && gap < v.halfLen + other.halfLen + 3.4) {
        shouldYield = true;
      }
    }

    const targetSpeed = shouldYield ? 0 : lane.speed;
    const accel = shouldYield ? 12.5 : 5.5;
    if (v.currentSpeed > targetSpeed) {
      v.currentSpeed = Math.max(targetSpeed, v.currentSpeed - accel * dt);
    } else {
      v.currentSpeed = Math.min(targetSpeed, v.currentSpeed + accel * dt);
    }

    v.braking = shouldYield || v.currentSpeed < lane.speed * 0.55;
    for (const bl of v.brakeLights) {
      const mat = bl.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = v.braking ? 2.2 : 0.25;
      mat.color.set(v.braking ? '#ff2a2a' : '#7f1d1d');
    }

    v.posCoord += lane.direction * v.currentSpeed * dt;

    // Loop smoothly at lane ends
    if (lane.direction === 1 && v.posCoord > lane.endCoord) {
      v.posCoord = lane.startCoord;
    } else if (lane.direction === -1 && v.posCoord < lane.endCoord) {
      v.posCoord = lane.startCoord;
    }

    if (lane.axis === 'NS') {
      v.x = lane.fixedCoord;
      v.z = v.posCoord;
    } else {
      v.x = v.posCoord;
      v.z = lane.fixedCoord;
    }
    v.mesh.position.set(v.x, 0, v.z);

    // Spin wheels proportionally
    const spin = v.currentSpeed * dt * 2.2;
    for (const w of v.wheels) {
      w.rotation.x += spin;
    }
  }

  private updateCameraAndSun(playerPos: Vec2, heading: number, lerpAlpha: number): void {
    // Subtle directional lead so upcoming corners & crossings stay clearly framed
    const leadX = Math.sin(heading) * 3.0;
    const leadZ = Math.cos(heading) * 3.0;
    const desiredTarget = new THREE.Vector3(playerPos.x + leadX, 0.8, playerPos.z + leadZ);
    this.cameraTarget.lerp(desiredTarget, lerpAlpha);

    // Clean warm quarter-view angle (South-East looking North-West so all turns are crystal clear!)
    const offset = new THREE.Vector3(16.5, 21.5, 20.5).multiplyScalar(this.cameraZoom);
    this.camera.position.copy(this.cameraTarget).add(offset);
    if (this.shakeTimer > 0 && this.shakeIntensity > 0) {
      const mag = (this.shakeTimer / this.shakeDuration) * this.shakeIntensity;
      this.camera.position.x += (Math.random() - 0.5) * mag * 2;
      this.camera.position.y += (Math.random() - 0.5) * mag * 1.4;
      this.camera.position.z += (Math.random() - 0.5) * mag * 2;
    }
    this.camera.lookAt(this.cameraTarget);

    // Player-tracking 2048x2048 directional shadow frustum so shadows NEVER disappear!
    this.sun.position.set(playerPos.x + 28, 44, playerPos.z + 22);
    this.sun.target.position.set(playerPos.x, 0, playerPos.z);
    this.sun.target.updateMatrixWorld();
  }

  private spawnDustPuff(
    pos: Vec2,
    style: 'normal' | 'gold' | 'turbo' | 'rainbow' = 'normal',
    jumpHeight = 0
  ): void {
    const rainbowPalette = ['#ef4444', '#f97316', '#facc15', '#4ade80', '#38bdf8', '#c084fc'];
    const color =
      style === 'rainbow'
        ? rainbowPalette[Math.floor(this.elapsedSec * 24) % rainbowPalette.length]
        : style === 'turbo'
          ? Math.random() > 0.5
            ? '#38bdf8'
            : '#fde047'
          : style === 'gold'
            ? '#fde047'
            : '#f5efe2';
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: style === 'normal' ? 0.55 : 0.88
    });
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(style === 'normal' ? 0.16 : 0.23, 8, 8),
      mat
    );
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.28,
      0.16 + jumpHeight * 0.65,
      pos.z + (Math.random() - 0.5) * 0.28
    );
    this.scene.add(mesh);
    this.dustPuffs.push({
      mesh,
      age: 0,
      maxAge: style === 'normal' ? 0.45 : 0.55,
      vx: (Math.random() - 0.5) * 0.85,
      vy: (style === 'normal' ? 0.7 : 1.1) + Math.random() * 0.4,
      vz: (Math.random() - 0.5) * 0.85
    });
  }

  private updateParticles(dt: number): void {
    // Click ripple
    if (this.clickMarkerAge < 0.7) {
      this.clickMarkerAge += dt;
      const t = this.clickMarkerAge / 0.7;
      const scale = 0.6 + t * 1.4;
      this.clickMarker.scale.set(scale, scale, 1);
      (this.clickMarker.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    } else {
      (this.clickMarker.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Expanding G'day sound-wave ring
    if (this.gdayRingAge < 0.65) {
      this.gdayRingAge += dt;
      const t = this.gdayRingAge / 0.65;
      const scale = 0.8 + t * 8.2;
      this.gdayRing.scale.set(scale, scale, 1);
      (this.gdayRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
    } else if (this.gdayRing.visible) {
      this.gdayRing.visible = false;
      (this.gdayRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Mario Double-Jump cloud air-puff ring
    if (this.doubleJumpRingAge < 0.36) {
      this.doubleJumpRingAge += dt;
      const t = this.doubleJumpRingAge / 0.36;
      const scale = 0.7 + t * 2.1;
      this.doubleJumpRing.scale.set(scale, scale, 1);
      (this.doubleJumpRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
    } else if (this.doubleJumpRing.visible) {
      this.doubleJumpRing.visible = false;
      (this.doubleJumpRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Walking dust puffs
    for (let i = this.dustPuffs.length - 1; i >= 0; i -= 1) {
      const p = this.dustPuffs[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        this.dustPuffs.splice(i, 1);
        continue;
      }
      const t = p.age / p.maxAge;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(1 + t * 1.5);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.5;
    }

    // Victory confetti
    if (this.confettiActive) {
      for (const c of this.confetti) {
        c.vy -= 9.5 * dt;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.mesh.rotation.x += c.rx * dt;
        c.mesh.rotation.y += c.ry * dt;
        if (c.mesh.position.y < 0.15) {
          c.mesh.position.y = 0.15;
          c.vx *= 0.85;
          c.vz *= 0.85;
          c.vy = 0;
        }
      }
    }
  }

  // ==================== WORLD CONSTRUCTION ====================

  private buildSkyDome(): void {
    const skyGeo = new THREE.SphereGeometry(290, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#1d6fd8') },
        midColor: { value: new THREE.Color('#77c3fb') },
        horizonColor: { value: new THREE.Color('#fff1d6') }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.24, 0.82, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      emissive: '#f8fafc',
      emissiveIntensity: 0.22
    });
    const positions: [number, number, number, number][] = [
      [-60, 48, 40, 1.2],
      [20, 54, 15, 1.5],
      [85, 50, -35, 1.3],
      [-25, 52, -95, 1.4],
      [60, 56, -145, 1.2],
      [115, 49, 65, 1.1]
    ];

    for (const [cx, cy, cz, scale] of positions) {
      const grp = new THREE.Group();
      const puffs: [number, number, number, number][] = [
        [0, 0, 0, 4.4],
        [-3.8, -0.5, 0.4, 3.3],
        [4.0, -0.4, -0.3, 3.6],
        [1.4, 1.4, 0.2, 3.1]
      ];
      for (const [px, py, pz, r] of puffs) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
        m.position.set(px, py, pz);
        grp.add(m);
      }
      grp.position.set(cx, cy, cz);
      grp.scale.setScalar(scale);
      this.scene.add(grp);
      this.clouds.push(grp);
    }
  }

  private buildTerrainAndStreets(): void {
    const built = buildPerfectStreetsAndDriveways(this.scene);
    this.reverseLightMats.push(...built.reverseLightMats);
    this.reversingCarGroup = built.reversingCarGroup;
  }

  private buildCrossings(): void {
    // Ground-level zebra bars, stop lines, sloped pram ramps & yellow TGSI pads
    // are rendered cleanly by streetGeometry.ts with zero Z-fighting.
    // Here we add the 3D upright crossing hardware & footpath markings.

    // Belisha flashing amber beacons on striped black-and-white poles
    this.addBelishaBeacon(-2.9, 24.7);
    this.addBelishaBeacon(2.9, 15.3);

    // Painted "LOOK RIGHT" & "LOOK LEFT" markings on Pembroke St Zebra approaches
    const lookRightTex = createRoadLookTextTexture('LOOK RIGHT');
    const lookRightMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.05),
      new THREE.MeshBasicMaterial({ map: lookRightTex, transparent: true })
    );
    lookRightMesh.rotation.x = -Math.PI / 2;
    lookRightMesh.position.set(0, 0.088, 25.8);
    this.scene.add(lookRightMesh);

    const lookLeftTex = createRoadLookTextTexture('LOOK LEFT');
    const lookLeftMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.05),
      new THREE.MeshBasicMaterial({ map: lookLeftTex, transparent: true })
    );
    lookLeftMesh.rotation.x = -Math.PI / 2;
    lookLeftMesh.rotation.z = Math.PI;
    lookLeftMesh.position.set(0, 0.088, 14.2);
    this.scene.add(lookLeftMesh);

    // Red-and-white NSW Children's Crossing flag posts & Belisha beacons on Norfolk Rd
    this.addChildCrossingPost(49.5, -132.5);
    this.addChildCrossingPost(38.5, -139.5);
    this.addBelishaBeacon(49.5, -139.5);
    this.addBelishaBeacon(38.5, -132.5);
  }

  private addBelishaBeacon(x: number, z: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    for (let i = 0; i < 8; i += 1) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.4, 10),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#111827' : '#f8fafc' })
      );
      seg.position.y = 0.2 + i * 0.4;
      seg.castShadow = true;
      grp.add(seg);
    }
    const globeMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
      roughness: 0.2
    });
    this.flashingBeacons.push(globeMat);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), globeMat);
    globe.position.y = 3.52;
    grp.add(globe);
    this.scene.add(grp);
  }

  private addChildCrossingPost(x: number, z: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.8, 10),
      new THREE.MeshStandardMaterial({ color: '#dc2626' })
    );
    pole.position.y = 1.4;
    pole.castShadow = true;
    grp.add(pole);

    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.55, 0.06),
      new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#c2410c', emissiveIntensity: 0.25 })
    );
    flag.position.set(0.45, 2.45, 0);
    grp.add(flag);
    this.scene.add(grp);
  }

  private buildRouteChevrons(): void {
    // Build triangular golden footpath chevrons spaced every 6.5m along ROUTE_WAYPOINTS
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.52);
    shape.lineTo(0.46, -0.25);
    shape.lineTo(0.22, -0.25);
    shape.lineTo(0, 0.14);
    shape.lineTo(-0.22, -0.25);
    shape.lineTo(-0.46, -0.25);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);

    let phaseCounter = 0;
    for (let i = 0; i < ROUTE_WAYPOINTS.length - 1; i += 1) {
      const a = ROUTE_WAYPOINTS[i];
      const b = ROUTE_WAYPOINTS[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const steps = Math.max(1, Math.floor(dist / 6.5));
      const angle = Math.atan2(dx, -dz);

      for (let s = 1; s <= steps; s += 1) {
        const t = s / (steps + 0.5);
        const px = a.x + dx * t;
        const pz = a.z + dz * t;
        const mat = new THREE.MeshBasicMaterial({
          color: '#facc15',
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide
        });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(px, 0.095, pz);
        m.rotation.y = -angle;
        this.scene.add(m);
        this.routeChevrons.push({ mesh: m, phase: phaseCounter * 0.45 });
        phaseCounter += 1;
      }
    }
  }

  private buildFederationHouse(x: number, z: number, rotY: number, isHome = false): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;

    const brick = createBrickTextures(2.5, 1.5, 'federation');
    const roofTex = createTerracottaRoofTextures(3, 2);

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 4.4, 8.2),
      new THREE.MeshStandardMaterial({
        map: brick.map,
        bumpMap: brick.bumpMap,
        bumpScale: 0.05,
        roughness: 0.85
      })
    );
    wall.position.y = 2.2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    grp.add(wall);

    // Pitched terracotta tiled hip roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(8.1, 3.1, 4),
      new THREE.MeshStandardMaterial({
        map: roofTex.map,
        bumpMap: roofTex.bumpMap,
        bumpScale: 0.07,
        roughness: 0.78
      })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 5.9;
    roof.castShadow = true;
    grp.add(roof);

    // Brick chimney
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 2.2, 0.95),
      new THREE.MeshStandardMaterial({ map: brick.map, roughness: 0.85 })
    );
    chimney.position.set(-2.6, 6.2, -1.2);
    chimney.castShadow = true;
    grp.add(chimney);

    // Timber front verandah (faces -Z in local space when rotY=0)
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 0.35, 2.5),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.82 })
    );
    deck.position.set(0, 0.18, -5.2);
    deck.receiveShadow = true;
    grp.add(deck);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.22, 2.8),
      new THREE.MeshStandardMaterial({ color: '#b4532a', roughness: 0.75 })
    );
    awning.position.set(0, 3.35, -5.3);
    awning.rotation.x = 0.18;
    awning.castShadow = true;
    grp.add(awning);

    const postMat = new THREE.MeshStandardMaterial({ color: '#fefce8', roughness: 0.7 });
    for (const px of [-4.6, -1.6, 1.6, 4.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), postMat);
      post.position.set(px, 1.75, -6.3);
      post.castShadow = true;
      grp.add(post);
    }

    // Front door & glowing warm Sydney morning windows
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 2.35, 0.16),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.65 })
    );
    door.position.set(0, 1.38, -4.12);
    grp.add(door);

    const winMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fde68a',
      emissiveIntensity: 0.35,
      roughness: 0.2
    });
    for (const wx of [-3.1, 3.1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.45, 0.16), winMat);
      win.position.set(wx, 2.25, -4.12);
      grp.add(win);
    }

    if (isHome) {
      const homeExtras = new THREE.Group();
      homeExtras.userData.keepWithGlb = true;
      // White timber picket fence + classic red brick letterbox
      const fenceMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 });
      for (let fx = -6.2; fx <= 6.2; fx += 0.65) {
        if (Math.abs(fx) < 1.9) continue; // Garden gate opening
        const picket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.12), fenceMat);
        picket.position.set(fx, 0.58, -9.8);
        picket.castShadow = true;
        homeExtras.add(picket);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.12, 0.14), fenceMat);
      rail.position.set(-4.1, 0.75, -9.8);
      homeExtras.add(rail);
      const rail2 = rail.clone();
      rail2.position.x = 4.1;
      homeExtras.add(rail2);

      // Brick letterbox
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 1.25, 0.55),
        new THREE.MeshStandardMaterial({ map: brick.map, roughness: 0.85 })
      );
      box.position.set(2.5, 0.62, -9.7);
      box.castShadow = true;
      homeExtras.add(box);
      grp.add(homeExtras);
    }

    const houseKeys: GlbModelKey[] = ['house-d', 'house-b', 'house-f', 'house-c', 'house-m'];
    grp.userData.glbSwap = {
      key: isHome ? 'house-d' : houseKeys[this.houseCounter % houseKeys.length],
      opts: { targetHeight: 7.4, rotY: 0 }
    };
    this.houseCounter += 1;

    this.scene.add(grp);
  }

  private buildHomeAndOxfordResidential(): THREE.Group {
    // 1. Player's Home at South-East (68, 76.2) facing North toward Oxford St
    this.buildFederationHouse(68, 76.2, 0, true);

    // Home garden gum tree & blooming Jacaranda (strictly clear of side driveway at x=74.6!)
    this.addJacarandaTree(60.8, 70.8, 0.95);
    this.addEucalyptusTree(80.2, 71.5, 1.0);

    // 3D Dad waving warmly right beside the front garden path!
    const dad = this.buildFriendlyAdult('#0f766e', '#1e293b', '#fed7aa', false);
    dad.group.position.set(65.4, 0.08, 67.2);
    dad.group.rotation.y = Math.PI * 0.65; // Facing toward the player on the front path
    dad.group.userData.glbSwap = { key: 'char-dad', opts: { targetHeight: 2.0 } };
    this.scene.add(dad.group);

    // Neighbouring Oxford St Federation houses (South & North sides)
    this.buildFederationHouse(52, 76.2, 0, false);
    this.buildFederationHouse(36.5, 76.2, 0, false);
    this.buildFederationHouse(62, 43.5, Math.PI, false);
    this.buildFederationHouse(45, 43.5, Math.PI, false);

    // Side-carport driveways, flush footpath crossovers & reversing red ute at (58.6, 67.5)
    // are built seamlessly by streetGeometry.ts!

    // Street trees along Oxford St East (strictly clear of all driveways & walkways)
    this.addJacarandaTree(48.2, 66.8, 0.9);
    this.addEucalyptusTree(31.5, 67.2, 0.9);
    this.addJacarandaTree(57, 48.2, 0.9);
    this.addEucalyptusTree(35, 48.2, 0.95);

    return dad.rightArm;
  }

  private buildOxfordShopsAndLibrary(): void {
    // North & South sides of Oxford St — strictly clear of Pembroke St walkway (x = -2.4..2.4)!
    const shopRow = [
      {
        x: 18.0,
        z: 44.0,
        w: 8.5,
        h: 5.4,
        wallColor: '#e7dfd3',
        awningColor: '#0284c7',
        title: 'EPPING LIBRARY',
        sub: '& COMMUNITY CENTRE'
      },
      {
        x: 8.8,
        z: 44.0,
        w: 7.5,
        h: 4.8,
        wallColor: '#fde68a',
        awningColor: '#e11d48',
        title: 'OXFORD ST BAKERY',
        sub: 'FRESH PIES & COFFEE'
      },
      {
        x: 10.5,
        z: 72.4,
        w: 9.0,
        h: 4.8,
        wallColor: '#e0f2fe',
        awningColor: '#16a34a',
        title: 'EPPING TOWN SHOPS',
        sub: 'OXFORD ST NSW 2121'
      }
    ];

    for (const s of shopRow) {
      const grp = new THREE.Group();
      grp.position.set(s.x, 0, s.z);
      const facingNorth = s.z > 62;
      const frontDir = facingNorth ? -1 : 1;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(s.w, s.h, 7.2),
        new THREE.MeshStandardMaterial({ color: s.wallColor, roughness: 0.82 })
      );
      body.position.y = s.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      grp.add(body);

      // Colourful striped awning
      for (let i = 0; i < 7; i += 1) {
        const segW = s.w / 7;
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(segW, 0.16, 2.2),
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? s.awningColor : '#ffffff',
            roughness: 0.65
          })
        );
        stripe.position.set(-s.w / 2 + segW * (i + 0.5), 3.1, frontDir * 4.5);
        stripe.rotation.x = frontDir * 0.22;
        stripe.castShadow = true;
        grp.add(stripe);
      }

      // High-DPI storefront sign
      const signTex = createSignTexture({
        title: s.title,
        subtitle: s.sub,
        bg: '#0f172a',
        fg: '#f8fafc',
        accent: s.awningColor,
        border: '#facc15'
      });
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(s.w * 0.84, 1.45),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(0, s.h + 1.15, frontDir * 4.2);
      if (facingNorth) sign.rotation.y = Math.PI;
      sign.userData.keepWithGlb = true;
      grp.add(sign);

      // Large glowing shopfront window
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(s.w * 0.72, 2.1, 0.15),
        new THREE.MeshStandardMaterial({
          color: '#bae6fd',
          emissive: '#fef08a',
          emissiveIntensity: 0.2,
          roughness: 0.2
        })
      );
      win.position.set(0, 1.45, frontDir * 3.62);
      grp.add(win);

      const shopKeys: GlbModelKey[] = ['shop-a', 'shop-c', 'shop-f'];
      grp.userData.glbSwap = {
        key: shopKeys[shopRow.indexOf(s) % shopKeys.length],
        opts: { targetHeight: 6.4, rotY: facingNorth ? Math.PI : 0 }
      };

      this.scene.add(grp);
    }
  }

  private buildEppingStationRail(): THREE.Group {
    // Elevated concrete rail viaduct running North-South along x = -26
    const concreteMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 270), concreteMat);
    deck.position.set(-26, 4.4, -30);
    deck.receiveShadow = true;
    deck.castShadow = true;
    this.scene.add(deck);

    // Viaduct concrete support piers
    for (let z = -150; z <= 90; z += 18) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.4, 2.2), concreteMat);
      pier.position.set(-26, 2.2, z);
      pier.castShadow = true;
      this.scene.add(pier);
    }

    // Twin steel rail tracks
    const railMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.35 });
    for (const rx of [-28.2, -26.8, -25.2, -23.8]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 270), railMat);
      rail.position.set(rx, 4.92, -30);
      this.scene.add(rail);
    }

    // Epping Station Platform Canopy (z = 16..52)
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 0.35, 36),
      new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.45 })
    );
    canopy.position.set(-26, 9.2, 34);
    canopy.castShadow = true;
    this.scene.add(canopy);

    // Big Epping Station M1/T9 signboard facing East toward Oxford/Pembroke St
    const stnTex = createSignTexture({
      title: 'EPPING STATION',
      subtitle: 'METRO M1  •  T9 NORTHERN LINE',
      bg: '#0072ce',
      fg: '#ffffff',
      accent: '#14b8a6',
      border: '#ffffff'
    });
    const stnSign = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 3.2),
      new THREE.MeshBasicMaterial({ map: stnTex })
    );
    stnSign.rotation.y = Math.PI / 2;
    stnSign.position.set(-20.1, 7.6, 34);
    this.scene.add(stnSign);

    // Animated sleek 4-car Sydney Metro / Waratah Train!
    const train = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });
    const tealMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.35 });
    const winMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2, metalness: 0.5 });

    for (let i = 0; i < 4; i += 1) {
      const car = new THREE.Group();
      car.position.z = i * 10.6;
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.0, 9.8), whiteMat);
      body.position.y = 1.8;
      body.castShadow = true;
      car.add(body);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.65, 9.82), tealMat);
      stripe.position.y = 1.05;
      car.add(stripe);

      const stripWin = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.95, 8.6), winMat);
      stripWin.position.y = 2.25;
      car.add(stripWin);

      train.add(car);
    }
    train.position.set(-24.5, 4.95, this.trainZ);
    this.scene.add(train);

    return train;
  }

  private buildPembrokePlazaAndJacarandas(): void {
    // Epping Station Bus Shelter Plaza on West side of Pembroke St
    const shelter = new THREE.Group();
    shelter.position.set(-14.5, 0, 38);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.18, 7.5),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 })
    );
    roof.position.y = 2.9;
    roof.castShadow = true;
    shelter.add(roof);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 2.5, 6.8),
      new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.6 })
    );
    glass.position.set(-1.3, 1.45, 0);
    shelter.add(glass);
    this.scene.add(shelter);

    // Blooming purple Sydney Jacarandas lining Pembroke St (Northbound & Eastbound)
    const jacarandaSpots: [number, number, number][] = [
      [6.2, 34, 1.15],
      [6.2, 8, 1.2],
      [6.2, -10, 1.1],
      [-14.5, 4, 1.15],
      [10, -16.5, 1.25],
      [22, -16.5, 1.15],
      [36, -16.5, 1.2],
      [14, -36.5, 1.1],
      [30, -36.5, 1.25],
      [44, -36.5, 1.15]
    ];
    for (const [jx, jz, sc] of jacarandaSpots) {
      this.addJacarandaTree(jx, jz, sc);
    }

    // Low-rise residential terrace / townhouses along Pembroke St South
    this.buildFederationHouse(24, -4.5, Math.PI, false);
    this.buildFederationHouse(39, -4.5, Math.PI, false);
  }

  private buildEppingOvalAndDevlinsCreek(): {
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
  } {
    // 1. Epping Oval on the RIGHT (East: x = 58..104, z = -86..-26)
    const ovalTex = createGrassTexture(6, 8, 'oval');
    const ovalMesh = new THREE.Mesh(
      new THREE.CircleGeometry(24, 40),
      new THREE.MeshStandardMaterial({ map: ovalTex, roughness: 0.92 })
    );
    ovalMesh.rotation.x = -Math.PI / 2;
    ovalMesh.scale.set(0.95, 1.25, 1);
    ovalMesh.position.set(81, 0.03, -56);
    ovalMesh.receiveShadow = true;
    this.scene.add(ovalMesh);

    // White oval cricket boundary ring
    const boundary = new THREE.Mesh(
      new THREE.RingGeometry(21.4, 21.85, 48),
      new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })
    );
    boundary.rotation.x = -Math.PI / 2;
    boundary.scale.set(0.95, 1.25, 1);
    boundary.position.set(81, 0.05, -56);
    this.scene.add(boundary);

    // Central tan cricket pitch strip
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.04, 15.5),
      new THREE.MeshStandardMaterial({ color: '#d6b482', roughness: 0.95 })
    );
    pitch.position.set(81, 0.045, -56);
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // White wooden oval fence along West edge next to the footpath
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.72 });
    for (let fz = -84; fz <= -28; fz += 4) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.18), fenceMat);
      post.position.set(57.2, 0.52, fz);
      post.castShadow = true;
      this.scene.add(post);
    }
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 56), fenceMat);
    topRail.position.set(57.2, 0.92, -56);
    this.scene.add(topRail);

    // Classic Epping Oval Pavilion
    const pav = new THREE.Group();
    pav.position.set(80, 0, -24.5);
    const brick = createBrickTextures(2, 1, 'school');
    const pavBody = new THREE.Mesh(
      new THREE.BoxGeometry(14, 4.0, 5.8),
      new THREE.MeshStandardMaterial({ map: brick.map, roughness: 0.85 })
    );
    pavBody.position.y = 2.0;
    pavBody.castShadow = true;
    pav.add(pavBody);
    const pavRoof = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.45, 7.2),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.7 })
    );
    pavRoof.position.y = 4.2;
    pavRoof.castShadow = true;
    pav.add(pavRoof);
    const pavSignTex = createSignTexture({
      title: 'EPPING OVAL PAVILION',
      subtitle: 'CITY OF PARRAMATTA',
      bg: '#14532d',
      fg: '#fef9c3',
      border: '#facc15'
    });
    const pavSign = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 1.5),
      new THREE.MeshBasicMaterial({ map: pavSignTex })
    );
    pavSign.position.set(0, 3.1, -2.96);
    pavSign.rotation.y = Math.PI;
    pav.add(pavSign);
    this.scene.add(pav);

    // 2. Devlins Creek Bushland on the LEFT (West: x = 18..47, z = -86..-34)
    // Shimmering creek water channel
    const creek = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 52),
      new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        emissive: '#0369a1',
        emissiveIntensity: 0.25,
        roughness: 0.18,
        metalness: 0.35
      })
    );
    creek.rotation.x = -Math.PI / 2;
    creek.position.set(32, 0.02, -60);
    this.scene.add(creek);

    // Swaying Eucalyptus Gum Trees + Long Grass Verge tufts right along path edge (x = 46..48.5)
    const gumSpots: [number, number, number][] = [
      [44, -40, 1.3],
      [39, -50, 1.45],
      [45, -60, 1.25],
      [38, -72, 1.5],
      [44, -81, 1.35],
      [25, -45, 1.4],
      [24, -66, 1.35],
      [60, -34, 1.2],
      [60, -82, 1.2]
    ];
    for (const [gx, gz, sc] of gumSpots) {
      const g = this.addEucalyptusTree(gx, gz, sc);
      this.swayingGums.push(g);
    }

    // Long bushland grass tufts along Devlins Creek verge (visual cue for snake quest!)
    const grassMat = new THREE.MeshStandardMaterial({ color: '#3f7d20', roughness: 0.9 });
    for (let z = -82; z <= -42; z += 3.2) {
      for (let k = 0; k < 3; k += 1) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.15, 5), grassMat);
        tuft.position.set(47.2 - k * 1.1 + (z % 2) * 0.3, 0.52, z + k * 0.6);
        tuft.rotation.z = (k - 1) * 0.18;
        tuft.castShadow = true;
        this.scene.add(tuft);
      }
    }

    // Timber park benches along the parkland path
    this.addParkBench(55.4, -38);
    this.addParkBench(55.4, -64);

    // 3. Animated 3D Australian Magpie circling overhead!
    const magpieGroup = new THREE.Group();
    const blackMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), blackMat);
    body.scale.set(0.85, 0.7, 1.55);
    magpieGroup.add(body);

    const nape = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.45), whiteMat);
    nape.position.set(0, 0.2, 0.15);
    magpieGroup.add(nape);

    const wingGeo = new THREE.BoxGeometry(1.15, 0.08, 0.45);
    const leftWing = new THREE.Mesh(wingGeo, blackMat);
    leftWing.position.set(-0.62, 0.05, 0);
    magpieGroup.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, blackMat);
    rightWing.position.set(0.62, 0.05, 0);
    magpieGroup.add(rightWing);

    magpieGroup.position.set(52, 7.2, -52);
    this.scene.add(magpieGroup);

    return { group: magpieGroup, leftWing, rightWing };
  }

  private buildNorfolkSchoolZoneAndSchool(): {
    teacherArm: THREE.Group;
    lollipopArm: THREE.Group;
  } {
    // 1. Iconic NSW 40 km/h SCHOOL ZONE flashing signs
    this.addNswSchoolZoneSign(55.0, -92);
    this.addNswSchoolZoneSign(55.0, -124);
    this.addNswSchoolZoneSign(37.5, -124);

    // 2. Blue-and-white Sydney NSW School Bus parked at Norfolk Rd Bus Bay (47.4, -112)
    const schoolBus = this.buildStaticNswSchoolBus();
    schoolBus.position.set(47.4, 0, -112);
    this.scene.add(schoolBus);

    // 3. Animated 3D Lollipop Crossing Supervisor at Norfolk Rd School Crossing!
    const supervisor = this.buildFriendlyAdult('#eaff00', '#1e3a8a', '#f1c27d', true);
    supervisor.group.position.set(49.2, 0, -133.2);
    supervisor.group.rotation.y = -Math.PI / 2;
    // Red octagonal STOP lollipop bat in hand
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0' })
    );
    pole.position.set(0, 0.45, 0);
    supervisor.rightArm.add(pole);

    const stopTex = createSignTexture({
      title: 'STOP',
      bg: '#dc2626',
      fg: '#ffffff',
      border: '#ffffff',
      width: 256,
      height: 256
    });
    const bat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.08, 8),
      new THREE.MeshStandardMaterial({ map: stopTex, roughness: 0.4 })
    );
    bat.rotation.x = Math.PI / 2;
    bat.position.set(0, 1.25, 0);
    supervisor.rightArm.add(bat);
    this.scene.add(supervisor.group);

    // 4. EPPING PUBLIC SCHOOL (2–16 Norfolk Rd, Epping NSW 2121)
    const school = new THREE.Group();
    school.position.set(17, 0, -136);

    const brick = createBrickTextures(4, 2, 'school');
    const roofTex = createTerracottaRoofTextures(5, 2.5);

    // Main heritage red-brick school building
    const mainHall = new THREE.Mesh(
      new THREE.BoxGeometry(14, 7.6, 26),
      new THREE.MeshStandardMaterial({
        map: brick.map,
        bumpMap: brick.bumpMap,
        bumpScale: 0.06,
        roughness: 0.85
      })
    );
    mainHall.position.y = 3.8;
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    school.add(mainHall);

    // Sandstone trim cornice
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 0.55, 26.5),
      new THREE.MeshStandardMaterial({ color: '#efe5ce', roughness: 0.8 })
    );
    trim.position.y = 7.65;
    school.add(trim);

    // Pitched heritage terracotta roof
    const sRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 10.6, 27, 4),
      new THREE.MeshStandardMaterial({
        map: roofTex.map,
        bumpMap: roofTex.bumpMap,
        bumpScale: 0.07,
        roughness: 0.78
      })
    );
    sRoof.rotation.x = Math.PI / 2;
    sRoof.rotation.y = Math.PI / 4;
    sRoof.scale.set(1, 0.44, 1);
    sRoof.position.y = 9.8;
    sRoof.castShadow = true;
    school.add(sRoof);

    // Central clock gable facing Norfolk Rd (+X)
    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.2, 20),
      new THREE.MeshStandardMaterial({ color: '#fefce8', roughness: 0.3 })
    );
    clockFace.rotation.z = Math.PI / 2;
    clockFace.position.set(7.15, 6.1, 0);
    school.add(clockFace);

    // Heritage school windows along East facade
    const winMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fde047',
      emissiveIntensity: 0.28,
      roughness: 0.2
    });
    for (const wz of [-9.5, -5.2, 5.2, 9.5]) {
      for (const wy of [2.5, 5.3]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.75, 2.2), winMat);
        w.position.set(7.05, wy, wz);
        school.add(w);
      }
    }

    this.scene.add(school);

    // Welcoming Epping Public School Arch Gate right at (32.5, -136)
    const archGrp = new THREE.Group();
    archGrp.position.set(32.5, 0, -136);
    const pillarMat = new THREE.MeshStandardMaterial({ map: brick.map, roughness: 0.85 });
    for (const pz of [-4.2, 4.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.6, 1.1), pillarMat);
      pillar.position.set(0, 2.3, pz);
      pillar.castShadow = true;
      archGrp.add(pillar);
    }
    const archSignTex = createSignTexture({
      title: 'EPPING PUBLIC SCHOOL',
      subtitle: '2–16 NORFOLK RD, EPPING NSW 2121',
      bg: '#7f1d1d',
      fg: '#fef08a',
      border: '#facc15',
      width: 768,
      height: 192
    });
    const archBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 1.85, 9.6),
      new THREE.MeshStandardMaterial({ map: archSignTex, roughness: 0.45 })
    );
    archBoard.position.set(0, 5.1, 0);
    archBoard.castShadow = true;
    archGrp.add(archBoard);
    this.scene.add(archGrp);

    // Twin Flagpoles flying Australian & NSW Flags!
    this.addFlagpole(27.5, -142.5, 'australia');
    this.addFlagpole(27.5, -129.5, 'nsw');

    // Smiling 3D Teacher waving warmly at the School Gate!
    const teacher = this.buildFriendlyAdult('#2563eb', '#1e293b', '#f5cba7', false);
    teacher.group.position.set(30.2, 0, -133.2);
    teacher.group.rotation.y = Math.PI / 2; // Facing East toward incoming student
    this.scene.add(teacher.group);

    // School playground shade trees
    this.addJacarandaTree(28, -149, 1.25);
    this.addEucalyptusTree(28, -122, 1.2);

    return {
      teacherArm: teacher.rightArm,
      lollipopArm: supervisor.rightArm
    };
  }

  private addFlagpole(x: number, z: number, kind: 'australia' | 'nsw'): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 9.2, 10),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.3 })
    );
    pole.position.y = 4.6;
    pole.castShadow = true;
    grp.add(pole);

    const flagTex = createFlagTexture(kind);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 1.4),
      new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.65 })
    );
    flag.position.set(1.45, 8.3, 0);
    grp.add(flag);
    this.flagMeshes.push(flag);
    this.scene.add(grp);
  }

  private addNswSchoolZoneSign(x: number, z: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 4.1, 10),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5 })
    );
    pole.position.y = 2.05;
    pole.castShadow = true;
    grp.add(pole);

    const signTex = createNswSchoolZone40Texture();
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 2.15, 0.1),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    board.position.y = 3.2;
    board.castShadow = true;
    grp.add(board);

    // Dual alternating flashing amber wig-wag LEDs above the sign
    const lMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5
    });
    const rMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.1
    });
    this.wigWagLeft.push(lMat);
    this.wigWagRight.push(rMat);

    const ledL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), lMat);
    ledL.position.set(-0.42, 4.46, 0.08);
    grp.add(ledL);
    const ledR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), rMat);
    ledR.position.set(0.42, 4.46, 0.08);
    grp.add(ledR);

    this.scene.add(grp);
  }

  private buildStaticNswSchoolBus(): THREE.Group {
    const bus = this.buildBusMesh();
    // Add flashing amber school bus wig-wag lamps on roof front/back
    const lMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5
    });
    const rMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.1
    });
    this.wigWagLeft.push(lMat);
    this.wigWagRight.push(rMat);

    const lampL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lMat);
    lampL.position.set(-0.85, 3.12, -4.32);
    bus.add(lampL);
    const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), rMat);
    lampR.position.set(0.85, 3.12, -4.32);
    bus.add(lampR);
    return bus;
  }

  private buildStreetSigns(): void {
    const addBlade = (title: string, x: number, z: number, rotY = 0): void => {
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.rotation.y = rotY;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: '#64748b' })
      );
      pole.position.y = 1.6;
      grp.add(pole);

      const tex = createSignTexture({
        title,
        bg: '#ffffff',
        fg: '#0f172a',
        border: '#15803d',
        width: 384,
        height: 112
      });
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.62, 0.08),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
      );
      blade.position.y = 3.05;
      grp.add(blade);
      this.scene.add(grp);
    };

    addBlade('OXFORD ST', 64.5, 65.2, 0);
    addBlade('OXFORD ST', 18.5, 65.2, 0);
    addBlade('PEMBROKE ST', -3.6, 58.5, Math.PI / 2);
    addBlade('PEMBROKE ST', 4.5, -24.8, 0);
    addBlade('EPPING OVAL', 56.5, -26.5, -Math.PI / 4);
    addBlade('NORFOLK RD', 55.2, -88.5, Math.PI / 2);
  }

  private addJacarandaTree(x: number, z: number, scale = 1): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.scale.setScalar(scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.44, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.92 })
    );
    trunk.position.y = 1.8;
    trunk.castShadow = true;
    grp.add(trunk);

    const blossomColors = ['#9333ea', '#a855f7', '#c084fc'];
    const puffs: [number, number, number, number][] = [
      [0, 4.9, 0, 2.3],
      [-1.5, 4.2, 0.7, 1.7],
      [1.6, 4.3, -0.5, 1.8],
      [0.3, 5.7, 0.8, 1.5]
    ];
    puffs.forEach(([px, py, pz, r], idx) => {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({
          color: blossomColors[idx % blossomColors.length],
          roughness: 0.88
        })
      );
      m.position.set(px, py, pz);
      m.castShadow = true;
      grp.add(m);
    });

    grp.userData.glbSwap = {
      key: 'tree-oak',
      opts: { targetHeight: 7.6, foliageTint: '#a855f7' }
    };
    this.scene.add(grp);
  }

  private addEucalyptusTree(x: number, z: number, scale = 1): THREE.Group {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.scale.setScalar(scale);

    const barkTex = createEucalyptusBarkTexture();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.46, 6.2, 10),
      new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.9 })
    );
    trunk.position.y = 3.1;
    trunk.castShadow = true;
    grp.add(trunk);

    const leafColors = ['#4d7c47', '#3f6e40', '#5d8c52'];
    const crowns: [number, number, number, number][] = [
      [0, 7.1, 0, 2.2],
      [-1.5, 6.2, 0.8, 1.65],
      [1.6, 6.5, -0.7, 1.75],
      [0.4, 8.2, 0.2, 1.45]
    ];
    crowns.forEach(([cx, cy, cz, r], i) => {
      const leaf = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({ color: leafColors[i % leafColors.length], roughness: 0.9 })
      );
      leaf.position.set(cx, cy, cz);
      leaf.castShadow = true;
      grp.add(leaf);
    });

    grp.userData.glbSwap = {
      key: 'tree-gum',
      opts: { targetHeight: 8.4, foliageTint: '#4c7c42' }
    };
    this.scene.add(grp);
    return grp;
  }

  private addParkBench(x: number, z: number): void {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const wood = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 2.1), wood);
    seat.position.y = 0.52;
    seat.castShadow = true;
    grp.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 2.1), wood);
    back.position.set(0.32, 0.85, 0);
    back.castShadow = true;
    grp.add(back);

    for (const lz of [-0.8, 0.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.52, 0.1), metal);
      leg.position.set(0, 0.26, lz);
      grp.add(leg);
    }
    this.scene.add(grp);
  }

  private buildJacarandaPetals(): { points: THREE.Points; basePositions: Float32Array } {
    const count = 220;
    const positions = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);

    for (let i = 0; i < count; i += 1) {
      // Concentrate softly across Pembroke St & Oxford St
      const onPembroke = i < 145;
      const x = onPembroke ? -12 + Math.random() * 68 : 2 + Math.random() * 72;
      const y = 1 + Math.random() * 11;
      const z = onPembroke ? -36 + Math.random() * 78 : 44 + Math.random() * 34;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#d8b4fe',
      size: 0.34,
      transparent: true,
      opacity: 0.82
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    return { points, basePositions: base };
  }

  private buildFriendlyAdult(
    shirtColor: string,
    pantsColor: string,
    skinColor: string,
    hasSunHat: boolean
  ): { group: THREE.Group; rightArm: THREE.Group } {
    const group = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
    const pants = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.75 });

    for (const lx of [-0.22, 0.22]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.95, 0.28), pants);
      leg.position.set(lx, 0.48, 0);
      leg.castShadow = true;
      group.add(leg);
    }

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.98, 0.42), shirt);
    torso.position.y = 1.42;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), skin);
    head.position.y = 2.22;
    head.castShadow = true;
    group.add(head);

    if (hasSunHat) {
      const hatMat = new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.8 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.07, 16), hatMat);
      brim.position.y = 2.42;
      group.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.24, 14), hatMat);
      crown.position.y = 2.54;
      group.add(crown);
    }

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.22), shirt);
    leftArm.position.set(-0.5, 1.44, 0);
    group.add(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.48, 1.76, 0);
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.22), shirt);
    armMesh.position.y = -0.28;
    rightArm.add(armMesh);
    group.add(rightArm);

    return { group, rightArm };
  }

  private buildPlayerAvatar(): {
    group: THREE.Group;
    rig: THREE.Group;
    schoolHatSlot: THREE.Group;
    shieldDome: THREE.Mesh;
    shieldDomeMat: THREE.MeshStandardMaterial;
    orbitStarsGroup: THREE.Group;
    magnetRing: THREE.Mesh;
    feverAuraRing: THREE.Mesh;
    feverAuraMat: THREE.MeshBasicMaterial;
    mountedScooter: THREE.Group;
    scooterFrontWheel: THREE.Mesh;
    scooterRearWheel: THREE.Mesh;
    leftLeg: THREE.Mesh;
    rightLeg: THREE.Mesh;
    leftArm: THREE.Mesh;
    rightArm: THREE.Mesh;
    backpack: THREE.Mesh;
  } {
    const group = new THREE.Group();

    // Soft ground contact shadow disc (stays glued to ground even while jumping!)
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 20),
      new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.3 })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.06;
    group.add(shadow);

    const rig = new THREE.Group();
    group.add(rig);

    const navyMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.65 });
    const darkNavy = new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.75 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.72 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.22, 0.66, 0.24);
    legGeo.translate(0, -0.33, 0);
    const leftLeg = new THREE.Mesh(legGeo, darkNavy);
    leftLeg.position.set(-0.16, 0.68, 0);
    leftLeg.castShadow = true;
    rig.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, darkNavy);
    rightLeg.position.set(0.16, 0.68, 0);
    rightLeg.castShadow = true;
    rig.add(rightLeg);

    // Epping Public School navy & gold uniform polo torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), navyMat);
    torso.position.y = 1.06;
    torso.castShadow = true;
    rig.add(torso);

    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.38), goldMat);
    goldBand.position.y = 1.18;
    rig.add(goldBand);

    // Bobbing school backpack (on back: -Z in local space since avatar faces +Z when heading=0)
    const backpack = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.56, 0.26),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 })
    );
    backpack.position.set(0, 1.24, -0.28);
    backpack.castShadow = true;
    rig.add(backpack);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.18, 0.58, 0.2);
    armGeo.translate(0, -0.25, 0);
    const leftArm = new THREE.Mesh(armGeo, navyMat);
    leftArm.position.set(-0.42, 1.32, 0);
    leftArm.castShadow = true;
    rig.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, navyMat);
    rightArm.position.set(0.42, 1.32, 0);
    rightArm.castShadow = true;
    rig.add(rightArm);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), skinMat);
    head.position.y = 1.7;
    head.castShadow = true;
    rig.add(head);

    // Classic Epping Broad-Brim Navy & Gold School Sun Hat (preserved across GLB char-kid hydration!)
    const schoolHatSlot = this.glbLib.buildBroadBrimHat();
    schoolHatSlot.position.set(0, 1.88, 0);
    schoolHatSlot.scale.setScalar(1.48);
    schoolHatSlot.userData.keepWithGlb = true;
    rig.add(schoolHatSlot);

    // Glowing Translucent Golden Protective Shield Dome above hat (for Magpie Swoop!)
    const shieldDomeMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.38,
      roughness: 0.15,
      metalness: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      shieldDomeMat
    );
    shieldDome.position.set(0, 1.32, 0);
    shieldDome.visible = false;
    shieldDome.userData.keepWithGlb = true;
    rig.add(shieldDome);

    // 3 Orbiting Golden Stars (Mario Star Shield & Super Fever Power-Up!)
    const orbitStarsGroup = new THREE.Group();
    orbitStarsGroup.position.set(0, 1.15, 0);
    orbitStarsGroup.visible = false;
    orbitStarsGroup.userData.keepWithGlb = true;
    const orbitStarMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.45
    });
    const orbitStarGeo = new THREE.OctahedronGeometry(0.22, 0);
    for (let i = 0; i < 3; i += 1) {
      const ang = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(orbitStarGeo, orbitStarMat);
      star.position.set(Math.cos(ang) * 1.05, 0, Math.sin(ang) * 1.05);
      star.userData.keepWithGlb = true;
      orbitStarsGroup.add(star);
    }
    rig.add(orbitStarsGroup);

    // Glowing Magenta/Gold Star Magnet Ring around player!
    const magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({
        color: '#e879f9',
        transparent: true,
        opacity: 0.78
      })
    );
    magnetRing.rotation.x = Math.PI / 2;
    magnetRing.position.y = 0.35;
    magnetRing.visible = false;
    magnetRing.userData.keepWithGlb = true;
    rig.add(magnetRing);

    // SUPER FEVER MODE Rainbow Aura Ring!
    const feverAuraMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const feverAuraRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.09, 10, 32),
      feverAuraMat
    );
    feverAuraRing.rotation.x = Math.PI / 2;
    feverAuraRing.position.y = 0.45;
    feverAuraRing.visible = false;
    feverAuraRing.userData.keepWithGlb = true;
    rig.add(feverAuraRing);

    // Mounted 3D Red-and-Gold Kick-Scooter under feet (hidden until mounted!)
    const builtScooter = buildKickScooterMesh();
    const mountedScooter = builtScooter.group;
    mountedScooter.position.set(0, -0.14, 0.04);
    mountedScooter.visible = false;
    rig.add(mountedScooter);

    this.scene.add(group);
    return {
      group,
      rig,
      schoolHatSlot,
      shieldDome,
      shieldDomeMat,
      orbitStarsGroup,
      magnetRing,
      feverAuraRing,
      feverAuraMat,
      mountedScooter,
      scooterFrontWheel: builtScooter.frontWheel,
      scooterRearWheel: builtScooter.rearWheel,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      backpack
    };
  }

  private buildBusMesh(): THREE.Group {
    const grp = new THREE.Group();
    const blue = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4 });
    const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const glass = new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.2, metalness: 0.4 });

    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.25, 8.6), blue);
    lower.position.y = 1.05;
    lower.castShadow = true;
    grp.add(lower);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(2.52, 1.35, 8.5), white);
    upper.position.y = 2.35;
    upper.castShadow = true;
    grp.add(upper);

    const winSide = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.9, 7.6), glass);
    winSide.position.y = 2.32;
    grp.add(winSide);

    const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
    for (const wx of [-1.26, 1.26]) {
      for (const wz of [-2.8, 2.8]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 14), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.48, wz);
        grp.add(w);
      }
    }
    return grp;
  }

  private buildTrafficVehicles(): void {
    const carColors = ['#ef4444', '#0284c7', '#f59e0b', '#10b981', '#6366f1', '#f8fafc', '#475569'];
    let colorIdx = 0;

    for (const lane of TRAFFIC_LANES) {
      for (let i = 0; i < lane.vehicleCount; i += 1) {
        const isBus = Boolean(lane.allowBus && i === 0);
        const built = isBus
          ? this.buildDynamicBus()
          : this.buildDynamicCar(carColors[colorIdx % carColors.length]);
        colorIdx += 1;

        const frac = (i + 0.35) / lane.vehicleCount;
        const posCoord = lane.startCoord + (lane.endCoord - lane.startCoord) * frac;

        // Mesh local forward = +Z
        let heading = 0;
        if (lane.axis === 'NS') {
          heading = lane.direction === 1 ? 0 : Math.PI;
        } else {
          heading = lane.direction === 1 ? Math.PI / 2 : -Math.PI / 2;
        }
        built.group.rotation.y = heading;

        const x = lane.axis === 'NS' ? lane.fixedCoord : posCoord;
        const z = lane.axis === 'NS' ? posCoord : lane.fixedCoord;
        built.group.position.set(x, 0, z);
        this.scene.add(built.group);

        this.vehicles.push({
          id: `${lane.id}-${i}`,
          lane,
          mesh: built.group,
          wheels: built.wheels,
          brakeLights: built.brakeLights,
          isBus,
          posCoord,
          currentSpeed: lane.speed,
          braking: false,
          x,
          z,
          heading,
          halfLen: isBus ? 4.35 : 2.15,
          halfWidth: isBus ? 1.3 : 1.02
        });
      }
    }
  }

  private buildDynamicCar(colorHex: string): {
    group: THREE.Group;
    wheels: THREE.Mesh[];
    brakeLights: THREE.Mesh[];
  } {
    const group = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.35,
      metalness: 0.22
    });
    const glass = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      roughness: 0.15,
      metalness: 0.45
    });

    // Main sculpted lower body (forward is +Z)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.72, 4.18), paint);
    chassis.position.y = 0.68;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    // Sloped cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.68, 2.2), paint);
    cabin.position.set(0, 1.34, -0.18);
    cabin.castShadow = true;
    group.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.5, 1.92), glass);
    windshield.position.set(0, 1.34, -0.16);
    group.add(windshield);

    // Glowing front headlights (+Z)
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fef08a',
      emissiveIntensity: 0.9
    });
    for (const hx of [-0.66, 0.66]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), headMat);
      hl.position.set(hx, 0.74, 2.1);
      group.add(hl);
    }

    // Glowing RED rear brake lights (-Z)
    const brakeLights: THREE.Mesh[] = [];
    for (const bx of [-0.68, 0.68]) {
      const bMat = new THREE.MeshStandardMaterial({
        color: '#7f1d1d',
        emissive: '#ef4444',
        emissiveIntensity: 0.25
      });
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.09), bMat);
      bl.position.set(bx, 0.76, -2.1);
      group.add(bl);
      brakeLights.push(bl);
    }

    // Spinning wheels
    const wheels: THREE.Mesh[] = [];
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
    for (const wx of [-0.98, 0.98]) {
      for (const wz of [-1.28, 1.28]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 14), tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.38, wz);
        group.add(w);
        wheels.push(w);
      }
    }

    return { group, wheels, brakeLights };
  }

  private buildDynamicBus(): {
    group: THREE.Group;
    wheels: THREE.Mesh[];
    brakeLights: THREE.Mesh[];
  } {
    const group = this.buildBusMesh();
    const brakeLights: THREE.Mesh[] = [];
    for (const bx of [-0.9, 0.9]) {
      const bMat = new THREE.MeshStandardMaterial({
        color: '#7f1d1d',
        emissive: '#ef4444',
        emissiveIntensity: 0.25
      });
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.1), bMat);
      bl.position.set(bx, 0.95, -4.32);
      group.add(bl);
      brakeLights.push(bl);
    }
    return { group, wheels: [], brakeLights };
  }
}
