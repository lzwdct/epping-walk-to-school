import * as THREE from 'three';
import { ROADS } from './traffic';
import type { ActiveQuestSlot, QuestId } from './types';

export const SCHOOL_GATE_Z = -255;
export const WALK_MIN_X = -8.5;
export const WALK_MAX_X = 8.5;
export const WALK_MAX_Z = 2.5;
export const WALK_MIN_Z = -257;

interface AnimatedProp {
  update: (t: number) => void;
}

interface QuestMarkerVisual {
  slotIndex: number;
  group: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  beacon: THREE.Mesh;
}

export class EppingWorld {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly groundMesh: THREE.Mesh;

  readonly playerGroup = new THREE.Group();
  private readonly playerLeftLeg = new THREE.Group();
  private readonly playerRightLeg = new THREE.Group();
  private readonly playerLeftArm = new THREE.Group();
  private readonly playerRightArm = new THREE.Group();
  private readonly playerHatGroup = new THREE.Group();
  private readonly playerBackpack = new THREE.Group();

  private readonly dadArm = new THREE.Group();
  private readonly teacherArm = new THREE.Group();
  private readonly targetRing: THREE.Mesh;
  private readonly flashingBeacons: THREE.MeshStandardMaterial[] = [];
  private readonly questPropsGroup = new THREE.Group();
  private readonly questMarkers: QuestMarkerVisual[] = [];
  private readonly animatedProps: AnimatedProp[] = [];
  private readonly confettiGroup = new THREE.Group();

  private walkPhase = 0;
  private elapsedTime = 0;
  private hatBounceTimer = 0;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8bc9f7);
    this.scene.fog = new THREE.Fog(0xb6defa, 62, 165);

    this.camera = new THREE.PerspectiveCamera(
      44,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      260
    );
    this.camera.position.set(14, 17, 16);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.groundMesh = this.buildTerrainAndRoads();
    this.buildSuburbanCorridor();
    this.buildPlayerAvatar();
    this.targetRing = this.buildTargetRing();
    this.scene.add(this.questPropsGroup);
    this.scene.add(this.confettiGroup);
    this.buildVictoryConfetti();
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xdff3ff, 0x6ea657, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 1.55);
    sun.position.set(36, 52, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 210;
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 75;
    sun.shadow.camera.bottom = -75;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    // Subtle warm sun disc in sky
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff5c2, fog: false })
    );
    sunDisc.position.set(58, 72, -160);
    this.scene.add(sunDisc);
  }

  private makeSignTexture(
    lines: string[],
    bg: string,
    fg: string,
    accent?: string,
    width = 512,
    height = 192
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    if (accent) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, width - 14, height - 14);
    }

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lineGap = height / (lines.length + 1);
    lines.forEach((line, idx) => {
      const fontSize = idx === 0 ? Math.min(44, Math.floor(width / Math.max(10, line.length * 0.62))) : 26;
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(line, width / 2, lineGap * (idx + 1));
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeSchoolZone40Texture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 384;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#f6c338';
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = '#182230';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 368);

    ctx.fillStyle = '#182230';
    ctx.textAlign = 'center';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.fillText('SCHOOL', 128, 58);
    ctx.fillText('ZONE', 128, 98);

    // Classic NSW red 40 circle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(128, 200, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d12c24';
    ctx.lineWidth = 16;
    ctx.stroke();

    ctx.fillStyle = '#182230';
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.fillText('40', 128, 224);

    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('8–9:30 AM', 128, 314);
    ctx.fillText('2:30–4 PM', 128, 346);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildTerrainAndRoads(): THREE.Mesh {
    // Lush suburban grass base
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 340),
      new THREE.MeshStandardMaterial({ color: 0x76b859, roughness: 0.94 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(0, -0.04, -130);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Main concrete footpath running from Home (z=+6) to Epping Public School (z=-260)
    const footpath = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 268),
      new THREE.MeshStandardMaterial({ color: 0xdad3c4, roughness: 0.88 })
    );
    footpath.rotation.x = -Math.PI / 2;
    footpath.position.set(0, 0.01, -128);
    footpath.receiveShadow = true;
    this.scene.add(footpath);

    // Kerb strips along footpath edges
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0xbcb5a6, roughness: 0.85 });
    for (const side of [-3.55, 3.55]) {
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 268), kerbMat);
      kerb.position.set(side, 0.04, -128);
      kerb.receiveShadow = true;
      this.scene.add(kerb);
    }

    // Subtle paving lines along footpath for sense of walking speed
    const paverMat = new THREE.MeshStandardMaterial({ color: 0xc2baa9, roughness: 0.9 });
    for (let z = 4; z >= -256; z -= 4) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 0.1), paverMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.015, z);
      this.scene.add(line);
    }

    // Build all 3 Sydney roads crossing the footpath
    const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.86 });
    const whitePaintMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });

    for (const road of ROADS) {
      const asphalt = new THREE.Mesh(
        new THREE.PlaneGeometry(130, road.halfWidth * 2),
        asphaltMat
      );
      asphalt.rotation.x = -Math.PI / 2;
      asphalt.position.set(0, 0.03, road.z);
      asphalt.receiveShadow = true;
      this.scene.add(asphalt);

      // Dashed white centreline
      for (let x = -54; x <= 54; x += 6.5) {
        if (road.hasZebraCrossing && Math.abs(x) < 5.5) continue;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.2), whitePaintMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(x, 0.04, road.z);
        this.scene.add(dash);
      }

      if (road.hasZebraCrossing) {
        // Crisp white Zebra Crossing stripes
        for (let sx = -2.75; sx <= 2.75; sx += 1.1) {
          const stripe = new THREE.Mesh(
            new THREE.PlaneGeometry(0.62, road.halfWidth * 1.75),
            whitePaintMat
          );
          stripe.rotation.x = -Math.PI / 2;
          stripe.position.set(sx, 0.045, road.z);
          this.scene.add(stripe);
        }

        // Stop lines upstream for AU left-hand drive
        const stopEast = new THREE.Mesh(new THREE.PlaneGeometry(0.45, road.halfWidth - 0.5), whitePaintMat);
        stopEast.rotation.x = -Math.PI / 2;
        stopEast.position.set(-4.8, 0.045, road.z - road.halfWidth * 0.5);
        this.scene.add(stopEast);

        const stopWest = new THREE.Mesh(new THREE.PlaneGeometry(0.45, road.halfWidth - 0.5), whitePaintMat);
        stopWest.rotation.x = -Math.PI / 2;
        stopWest.position.set(4.8, 0.045, road.z + road.halfWidth * 0.5);
        this.scene.add(stopWest);

        // Classic NSW flashing amber Zebra Crossing poles & beacons
        this.addZebraBeaconPole(-4.3, road.z + road.halfWidth + 0.8);
        this.addZebraBeaconPole(4.3, road.z - road.halfWidth - 0.8);
      } else {
        // Unmarked road kerb warning bollards (subtle visual cue!)
        this.addStreetSign(-4.4, road.z + road.halfWidth + 1.0, ['STOP • LOOK', 'NO ZEBRA'], '#d94a38', '#ffffff');
      }

      if (road.isSchoolZone) {
        // Classic NSW School Zone painted "dragon's teeth" triangles along road edges
        for (const x of [-16, -12, -8, 8, 12, 16]) {
          for (const side of [-1, 1]) {
            const tooth = new THREE.Mesh(new THREE.CircleGeometry(0.55, 3), whitePaintMat);
            tooth.rotation.x = -Math.PI / 2;
            tooth.rotation.z = side === 1 ? Math.PI / 2 : -Math.PI / 2;
            tooth.position.set(x, 0.045, road.z + side * (road.halfWidth - 0.7));
            this.scene.add(tooth);
          }
        }
      }
    }

    return grass;
  }

  private addZebraBeaconPole(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 4.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x2a3441 })
    );
    pole.position.y = 2.05;
    pole.castShadow = true;
    group.add(pole);

    // Yellow NSW pedestrian diamond sign
    const diamond = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.95, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xf6c338, roughness: 0.4 })
    );
    diamond.position.set(0, 2.75, 0);
    diamond.rotation.z = Math.PI / 4;
    group.add(diamond);

    // Flashing amber beacon globe on top
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffa726,
      emissive: 0xff9100,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    this.flashingBeacons.push(beaconMat);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 14), beaconMat);
    globe.position.y = 4.25;
    group.add(globe);

    this.scene.add(group);
  }

  private addStreetSign(x: number, z: number, lines: string[], bg: string, fg: string): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8),
      new THREE.MeshStandardMaterial({ color: 0x64748b })
    );
    pole.position.y = 1.5;
    group.add(pole);

    const tex = this.makeSignTexture(lines, bg, fg, '#ffffff', 384, 160);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.95, 0.1),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
    );
    board.position.y = 2.95;
    board.castShadow = true;
    group.add(board);

    this.scene.add(group);
  }

  private addSchoolZone40Sign(x: number, z: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 3.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x64748b })
    );
    pole.position.y = 1.7;
    group.add(pole);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 2.0, 0.12),
      new THREE.MeshStandardMaterial({ map: this.makeSchoolZone40Texture(), roughness: 0.4 })
    );
    sign.position.y = 3.1;
    sign.castShadow = true;
    group.add(sign);

    // Flashing NSW School Zone amber LEDs above sign
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0xffaa00,
      emissiveIntensity: 1.5,
    });
    this.flashingBeacons.push(ledMat);
    for (const dx of [-0.36, 0.36]) {
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), ledMat);
      led.position.set(dx, 4.25, 0.04);
      group.add(led);
    }

    this.scene.add(group);
  }

  private buildSuburbanCorridor(): void {
    // --- HOME & DAD ON PORCH (z = +7) ---
    this.buildHomeAndDad();

    // --- ZONE 1: Crandon Rd / Oxford St Aussie Houses (z: -6 to -36 & -56) ---
    this.addAussieHouse(-14.5, -14, 0xb8523d, 0x8f3c26, 0);
    this.addAussieHouse(14.5, -18, 0xe8dcc4, 0x3b6e5c, Math.PI);
    this.addAussieHouse(-14.5, -31, 0xc46b4c, 0x6f3928, 0);
    this.addAussieHouse(14.5, -33, 0xd8c3a5, 0x334155, Math.PI);
    this.addStreetSign(4.5, -38.5, ['CRANDON RD', 'OXFORD ST'], '#16325b', '#ffffff');

    // Blooming purple Jacarandas & Eucalyptus gum trees in Zone 1
    this.addJacarandaTree(-7.2, -9);
    this.addGumTree(7.4, -12);
    this.addJacarandaTree(7.8, -26);
    this.addGumTree(-7.5, -35);

    // --- ZONE 2: Epping Station Plaza & Pembroke St (z: -56 to -105) ---
    this.buildEppingStationPlaza();
    this.addStreetSign(4.5, -104, ['PEMBROKE ST', 'ZEBRA AHEAD'], '#16325b', '#f4b942');
    this.addJacarandaTree(-7.4, -99);
    this.addJacarandaTree(7.4, -94);

    // --- ZONE 3: Epping Oval & Devlins Creek Bushland (z: -122 to -192) ---
    this.buildEppingOvalAndBushland();

    // --- ZONE 4: Norfolk Rd 40 km/h School Zone, Sydney Bus Shelter & Epping Public School ---
    this.addSchoolZone40Sign(-4.6, -196);
    this.addSchoolZone40Sign(4.6, -218);
    this.addStreetSign(-4.6, -218, ['NORFOLK RD', 'EPPING NSW 2121'], '#16325b', '#ffffff');
    this.buildSydneyBusShelter(6.2, -206);
    this.addJacarandaTree(-7.5, -206);
    this.addGumTree(-7.8, -216);
    this.addJacarandaTree(8.2, -216);

    // --- EPPING PUBLIC SCHOOL GATE & BUILDINGS (z = -255..-275) ---
    this.buildEppingPublicSchool();
  }

  private buildHomeAndDad(): void {
    // Home house facing -Z (down the walk)
    this.addAussieHouse(0, 9.5, 0xb8523d, 0x8f3c26, -Math.PI / 2);

    // Front porch deck & picket fence
    const porch = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 0.35, 3.6),
      new THREE.MeshStandardMaterial({ color: 0xc9b497, roughness: 0.85 })
    );
    porch.position.set(0, 0.17, 3.8);
    porch.receiveShadow = true;
    this.scene.add(porch);

    // Letterbox "24"
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.1, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x475569 })
    );
    post.position.set(-4.2, 0.55, -2.2);
    this.scene.add(post);
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.36, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f })
    );
    box.position.set(-4.2, 1.18, -2.2);
    this.scene.add(box);

    // Dad standing on the front porch waving
    const dad = new THREE.Group();
    dad.position.set(2.1, 0.35, 3.1);

    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.9, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x263547 })
    );
    legs.position.y = 0.45;
    dad.add(legs);

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.88, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x2d7a4f })
    );
    torso.position.y = 1.3;
    torso.castShadow = true;
    dad.add(torso);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xf0be96 })
    );
    head.position.y = 2.0;
    head.castShadow = true;
    dad.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.29, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x4a3325 })
    );
    hair.position.y = 2.04;
    dad.add(hair);

    // Waving arm
    this.dadArm.position.set(-0.42, 1.62, 0);
    const armMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.65, 0.18),
      new THREE.MeshStandardMaterial({ color: 0xf0be96 })
    );
    armMesh.position.y = 0.25;
    this.dadArm.add(armMesh);
    dad.add(this.dadArm);

    this.scene.add(dad);
    this.addJacarandaTree(-6.8, 5.0);
    this.addGumTree(7.4, 4.2);
  }

  private addAussieHouse(
    x: number,
    z: number,
    wallHex: number,
    roofHex: number,
    rotY: number
  ): void {
    const house = new THREE.Group();
    house.position.set(x, 0, z);
    house.rotation.y = rotY;

    const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.82 });
    const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfdfaf2, roughness: 0.6 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0xaad4f0, roughness: 0.2 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.3, 10.6), wallMat);
    body.position.y = 2.15;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);

    // Hip/pitched Aussie terracotta or Colorbond roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 3.1, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 5.8;
    roof.castShadow = true;
    house.add(roof);

    // Windows facing footpath (+X in local space)
    for (const wz of [-2.8, 2.8]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 1.8), trimMat);
      frame.position.set(4.62, 2.4, wz);
      house.add(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.26, 1.54), winMat);
      pane.position.set(4.64, 2.4, wz);
      house.add(pane);
    }

    // Front door
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 1.15), trimMat);
    door.position.set(4.62, 1.15, 0);
    house.add(door);

    // Concrete driveway beside house
    const driveway = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 3.2),
      new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.9 })
    );
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(7.4, 0.02, -3.5);
    house.add(driveway);

    // White picket front fence
    const fence = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 9.5), trimMat);
    fence.position.set(6.8, 0.48, 1.6);
    fence.castShadow = true;
    house.add(fence);

    this.scene.add(house);
  }

  private addGumTree(x: number, z: number, scale = 1): void {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    // Pale smooth-bark Australian eucalyptus trunk
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.38, 4.8, 8),
      new THREE.MeshStandardMaterial({ color: 0xd4cbb8, roughness: 0.9 })
    );
    trunk.position.y = 2.4;
    trunk.castShadow = true;
    tree.add(trunk);

    // Sage-eucalyptus canopy puffs
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x458055, roughness: 0.88 });
    const puffs = [
      [0, 5.2, 0, 2.1],
      [-1.2, 4.6, 0.7, 1.5],
      [1.2, 4.8, -0.6, 1.6],
      [0.2, 6.2, 0.4, 1.4],
    ];
    for (const [px, py, pz, r] of puffs) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      tree.add(puff);
    }

    this.scene.add(tree);
  }

  private addJacarandaTree(x: number, z: number, scale = 1): void {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.34, 3.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x6b5647, roughness: 0.92 })
    );
    trunk.position.y = 1.9;
    trunk.castShadow = true;
    tree.add(trunk);

    // Vibrant Sydney spring purple jacaranda blossom canopy
    const purpleA = new THREE.MeshStandardMaterial({ color: 0x8a64d6, roughness: 0.82 });
    const purpleB = new THREE.MeshStandardMaterial({ color: 0xa482e8, roughness: 0.82 });
    const puffs: [number, number, number, number, boolean][] = [
      [0, 4.4, 0, 2.2, true],
      [-1.4, 3.8, 0.6, 1.6, false],
      [1.3, 4.0, -0.7, 1.7, false],
      [0.3, 5.2, 0.5, 1.5, true],
    ];
    for (const [px, py, pz, r, alt] of puffs) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), alt ? purpleA : purpleB);
      puff.position.set(px, py, pz);
      puff.castShadow = true;
      tree.add(puff);
    }

    // Fallen purple petals carpet on nature strip
    const petals = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 14),
      new THREE.MeshStandardMaterial({ color: 0x9c7ce0, roughness: 0.95 })
    );
    petals.rotation.x = -Math.PI / 2;
    petals.position.y = 0.012;
    tree.add(petals);

    this.scene.add(tree);
  }

  private buildEppingStationPlaza(): void {
    // Wider paved plaza at Epping Station
    const plaza = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 34),
      new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.85 })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(-4, 0.008, -75);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Epping Station building on left side (x = -14, z = -75)
    const station = new THREE.Group();
    station.position.set(-14.5, 0, -75);

    const hall = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 5.8, 22),
      new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.65 })
    );
    hall.position.y = 2.9;
    hall.castShadow = true;
    station.add(hall);

    // Sydney Metro teal roof fascia + T9 orange accent
    const tealBand = new THREE.Mesh(
      new THREE.BoxGeometry(9.0, 0.95, 22.4),
      new THREE.MeshStandardMaterial({ color: 0x008b8b, roughness: 0.4 })
    );
    tealBand.position.y = 5.65;
    station.add(tealBand);

    const orangeBand = new THREE.Mesh(
      new THREE.BoxGeometry(9.1, 0.35, 22.5),
      new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.4 })
    );
    orangeBand.position.y = 5.0;
    station.add(orangeBand);

    // Station Name Banner
    const signTex = this.makeSignTexture(
      ['EPPING STATION', 'Sydney Metro • T9 Northern Line'],
      '#007c80',
      '#ffffff',
      '#f4b942',
      640,
      192
    );
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 2.1, 9.6),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 })
    );
    signBoard.position.set(4.4, 3.8, 0);
    station.add(signBoard);

    this.scene.add(station);

    // Overhead Station Footbridge arch spanning further left/above
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(10, 1.4, 3.4),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5 })
    );
    bridge.position.set(-19, 7.2, -75);
    this.scene.add(bridge);

    // Local Epping Corner Shops on right side (x = +13.5)
    const shopColours = [
      { wall: 0xf4e4cc, awning: 0x245d8f, name: 'EPPING BAKERY' },
      { wall: 0xead7c3, awning: 0x2d7a4f, name: 'OXFORD NEWSAGENT' },
      { wall: 0xf3dfd0, awning: 0xc94a38, name: 'JACARANDA CAFE' },
    ];
    shopColours.forEach((shop, idx) => {
      const sz = -64 - idx * 12;
      const g = new THREE.Group();
      g.position.set(13.8, 0, sz);

      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(8.2, 5.2, 10.2),
        new THREE.MeshStandardMaterial({ color: shop.wall, roughness: 0.78 })
      );
      bldg.position.y = 2.6;
      bldg.castShadow = true;
      g.add(bldg);

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.3, 10.4),
        new THREE.MeshStandardMaterial({ color: shop.awning, roughness: 0.55 })
      );
      awning.position.set(-5.2, 3.2, 0);
      awning.rotation.z = 0.14;
      awning.castShadow = true;
      g.add(awning);

      const shopTex = this.makeSignTexture([shop.name], '#16325b', '#ffffff', '#f4b942', 384, 96);
      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.9, 6.2),
        new THREE.MeshStandardMaterial({ map: shopTex })
      );
      fascia.position.set(-4.15, 4.15, 0);
      g.add(fascia);

      this.scene.add(g);
    });
  }

  private buildEppingOvalAndBushland(): void {
    // Left Side: Epping Oval bright green sports field
    const oval = new THREE.Mesh(
      new THREE.CircleGeometry(28, 32),
      new THREE.MeshStandardMaterial({ color: 0x5ca946, roughness: 0.9 })
    );
    oval.rotation.x = -Math.PI / 2;
    oval.position.set(-34, 0.01, -156);
    oval.receiveShadow = true;
    this.scene.add(oval);

    const boundaryRing = new THREE.Mesh(
      new THREE.RingGeometry(24.5, 25.1, 36),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    boundaryRing.rotation.x = -Math.PI / 2;
    boundaryRing.position.set(-34, 0.02, -156);
    this.scene.add(boundaryRing);

    this.addStreetSign(-5.2, -132, ['EPPING OVAL', 'COMMUNITY PARK'], '#2d7a4f', '#ffffff');

    // Park benches along oval edge
    for (const bz of [-139, -162]) {
      this.addParkBench(-5.5, bz);
    }

    // Right Side: Devlins Creek Bushland — dense tall eucalyptus gums, sandstone boulders, native tussocks
    this.addStreetSign(5.4, -166, ['DEVLINS CREEK', 'BUSHLAND WALK'], '#2d7a4f', '#f4b942');

    const rockMat = new THREE.MeshStandardMaterial({ color: 0xb99d79, roughness: 0.92 });
    const tussockMat = new THREE.MeshStandardMaterial({ color: 0x628c3d, roughness: 0.95 });

    for (let z = -126; z >= -190; z -= 8) {
      this.addGumTree(8.5 + (Math.abs(z) % 5), z, 1.15);
      this.addGumTree(15.5, z - 3, 1.3);
      if (z % 16 === 0) {
        this.addGumTree(-8.2, z, 1.05);
      }

      // Sandstone boulder
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), rockMat);
      rock.scale.set(1.4, 0.7, 1.1);
      rock.position.set(6.2 + (Math.abs(z) % 3) * 0.6, 0.35, z + 2);
      rock.castShadow = true;
      this.scene.add(rock);

      // Native long grass tufts
      for (let g = 0; g < 3; g++) {
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 5), tussockMat);
        tuft.position.set(5.1 + g * 1.1, 0.5, z - 2 + (g % 2));
        this.scene.add(tuft);
      }
    }

    // Timber bushland railing along right side
    const railMat = new THREE.MeshStandardMaterial({ color: 0x7d5a3b, roughness: 0.9 });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 62), railMat);
    rail.position.set(4.8, 0.95, -158);
    this.scene.add(rail);
    for (let pz = -128; pz >= -188; pz -= 6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), railMat);
      post.position.set(4.8, 0.55, pz);
      this.scene.add(post);
    }
  }

  private addParkBench(x: number, z: number): void {
    const bench = new THREE.Group();
    bench.position.set(x, 0, z);
    bench.rotation.y = Math.PI / 2;
    const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.6 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.6), wood);
    seat.position.y = 0.55;
    seat.castShadow = true;
    bench.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.1), wood);
    back.position.set(0, 0.92, -0.26);
    bench.add(back);

    for (const lx of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.55), iron);
      leg.position.set(lx, 0.27, 0);
      bench.add(leg);
    }

    this.scene.add(bench);
  }

  private buildSydneyBusShelter(x: number, z: number): void {
    const shelter = new THREE.Group();
    shelter.position.set(x, 0, z);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xb7dff7,
      transparent: true,
      opacity: 0.55,
      roughness: 0.15,
    });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 5.2), frameMat);
    roof.position.y = 2.85;
    roof.castShadow = true;
    shelter.add(roof);

    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 4.8), glassMat);
    backGlass.position.set(1.05, 1.4, 0);
    shelter.add(backGlass);

    for (const pz of [-2.3, 2.3]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), frameMat);
      post.position.set(1.0, 1.4, pz);
      shelter.add(post);
    }

    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.12, 3.6),
      new THREE.MeshStandardMaterial({ color: 0xf4b942 })
    );
    seat.position.set(0.55, 0.55, 0);
    shelter.add(seat);

    // Classic NSW Blue & Yellow Bus Stop pole
    const busPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x0072ce })
    );
    busPole.position.set(-1.3, 1.6, -2.6);
    shelter.add(busPole);

    const busSignTex = this.makeSignTexture(['BUS STOP', 'Norfolk Rd'], '#0072ce', '#ffffff', '#f4b942', 256, 128);
    const busSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.65, 0.1),
      new THREE.MeshStandardMaterial({ map: busSignTex })
    );
    busSign.position.set(-1.3, 3.1, -2.6);
    shelter.add(busSign);

    this.scene.add(shelter);
  }

  private buildEppingPublicSchool(): void {
    const school = new THREE.Group();
    school.position.set(0, 0, SCHOOL_GATE_Z);

    // Paved welcoming courtyard
    const courtyard = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 26),
      new THREE.MeshStandardMaterial({ color: 0xded5c5, roughness: 0.85 })
    );
    courtyard.rotation.x = -Math.PI / 2;
    courtyard.position.set(0, 0.015, -10);
    courtyard.receiveShadow = true;
    school.add(courtyard);

    // Brick gate pillars & wrought-iron fence
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xa64433, roughness: 0.82 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfdfaf2, roughness: 0.65 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x16325b, roughness: 0.4 });

    for (const px of [-5.2, 5.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.4, 1.3), brickMat);
      pillar.position.set(px, 2.2, 0);
      pillar.castShadow = true;
      school.add(pillar);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.32, 1.55), creamMat);
      cap.position.set(px, 4.5, 0);
      school.add(cap);
    }

    // Side school perimeter fences
    for (const side of [-1, 1]) {
      const fence = new THREE.Mesh(new THREE.BoxGeometry(15, 1.8, 0.25), ironMat);
      fence.position.set(side * 13.2, 0.9, 0);
      school.add(fence);
    }

    // Welcoming Overhead Banner: EPPING PUBLIC SCHOOL — 2–16 Norfolk Rd
    const bannerTex = this.makeSignTexture(
      ['EPPING PUBLIC SCHOOL', '2–16 Norfolk Rd, Epping NSW 2121'],
      '#16325b',
      '#ffffff',
      '#f4b942',
      1024,
      220
    );
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 2.3, 0.35),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.35 })
    );
    banner.position.set(0, 5.25, 0);
    banner.castShadow = true;
    school.add(banner);

    // Main Heritage + Modern Aussie School Building behind courtyard
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(24, 6.2, 9.5), brickMat);
    mainHall.position.set(0, 3.1, -15);
    mainHall.castShadow = true;
    mainHall.receiveShadow = true;
    school.add(mainHall);

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(16, 4.2, 4),
      new THREE.MeshStandardMaterial({ color: 0x355b4b, roughness: 0.72 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.3, 1, 0.65);
    roof.position.set(0, 8.2, -15);
    roof.castShadow = true;
    school.add(roof);

    // School windows
    const winMat = new THREE.MeshStandardMaterial({ color: 0xb7dff7, roughness: 0.2 });
    for (let wx = -8; wx <= 8; wx += 4) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 0.2), winMat);
      win.position.set(wx, 3.4, -10.2);
      school.add(win);
    }

    // Flagpole with stylised navy/gold Aussie school flag
    const flagpole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 8.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
    );
    flagpole.position.set(-8.5, 4.25, -4.5);
    school.add(flagpole);

    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.35, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x16325b })
    );
    flag.position.set(-7.3, 7.6, -4.5);
    school.add(flag);

    const flagStar = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.45, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xf4b942 })
    );
    flagStar.position.set(-7.6, 7.6, -4.5);
    school.add(flagStar);

    // Smiling teacher / crossing supervisor waving at the school gate
    const teacher = new THREE.Group();
    teacher.position.set(3.4, 0, -1.5);

    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.46, 0.9, 10),
      new THREE.MeshStandardMaterial({ color: 0x16325b })
    );
    skirt.position.y = 0.45;
    teacher.add(skirt);

    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.8, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xf4b942 })
    );
    vest.position.y = 1.25;
    vest.castShadow = true;
    teacher.add(vest);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xf3c39e })
    );
    head.position.y = 1.92;
    teacher.add(head);

    this.teacherArm.position.set(-0.38, 1.56, 0);
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.62, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xf3c39e })
    );
    arm.position.y = 0.24;
    this.teacherArm.add(arm);
    teacher.add(this.teacherArm);

    school.add(teacher);

    // Jacarandas framing the school gate
    this.addJacarandaTree(-10.5, SCHOOL_GATE_Z + 4, 1.15);
    this.addJacarandaTree(10.5, SCHOOL_GATE_Z + 4, 1.15);

    this.scene.add(school);
  }

  private buildPlayerAvatar(): void {
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x16325b, roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.5 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf6cba4, roughness: 0.65 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1c222b, roughness: 0.8 });
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xd94a38, roughness: 0.6 });
    const bottleMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });

    // Legs (with pivot at hip for walk cycle)
    const buildLeg = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 0.65, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.22), skinMat);
      leg.position.y = -0.26;
      leg.castShadow = true;
      pivot.add(leg);

      const sock = new THREE.Mesh(
        new THREE.BoxGeometry(0.23, 0.16, 0.23),
        new THREE.MeshStandardMaterial({ color: 0xffffff })
      );
      sock.position.y = -0.46;
      pivot.add(sock);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.34), shoeMat);
      shoe.position.set(0, -0.58, -0.04);
      shoe.castShadow = true;
      pivot.add(shoe);

      this.playerGroup.add(pivot);
    };

    buildLeg(this.playerLeftLeg, -0.17);
    buildLeg(this.playerRightLeg, 0.17);

    // Aussie school uniform torso (navy + gold school stripe)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), navyMat);
    torso.position.y = 1.02;
    torso.castShadow = true;
    this.playerGroup.add(torso);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.38), goldMat);
    collar.position.y = 1.32;
    this.playerGroup.add(collar);

    // Arms
    const buildArm = (pivot: THREE.Group, xOffset: number) => {
      pivot.position.set(xOffset, 1.3, 0);
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.2), navyMat);
      sleeve.position.y = -0.1;
      pivot.add(sleeve);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.38, 0.15), skinMat);
      arm.position.y = -0.34;
      arm.castShadow = true;
      pivot.add(arm);

      this.playerGroup.add(pivot);
    };
    buildArm(this.playerLeftArm, -0.4);
    buildArm(this.playerRightArm, 0.4);

    // Backpack + water bottle peeking out side pocket
    this.playerBackpack.position.set(0, 1.04, 0.27);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.24), bagMat);
    pack.castShadow = true;
    this.playerBackpack.add(pack);

    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8), bottleMat);
    bottle.position.set(0.28, 0.06, 0);
    this.playerBackpack.add(bottle);
    this.playerGroup.add(this.playerBackpack);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), skinMat);
    head.position.y = 1.66;
    head.castShadow = true;
    this.playerGroup.add(head);

    // Expressive eyes facing forward (-Z)
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a202c });
    for (const ex of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
      eye.position.set(ex, 1.68, -0.25);
      this.playerGroup.add(eye);
    }

    // Broad-brim Navy & Gold Aussie School Sun Hat ("No Hat, No Play!")
    this.playerHatGroup.position.set(0, 1.88, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.05, 18), navyMat);
    brim.castShadow = true;
    this.playerHatGroup.add(brim);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.29, 0.22, 16), navyMat);
    crown.position.y = 0.12;
    this.playerHatGroup.add(crown);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.06, 16), goldMat);
    band.position.y = 0.05;
    this.playerHatGroup.add(band);

    this.playerGroup.add(this.playerHatGroup);
    this.playerGroup.position.set(0, 0, 0);
    this.scene.add(this.playerGroup);
  }

  private buildTargetRing(): THREE.Mesh {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.62, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf4b942,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.visible = false;
    this.scene.add(ring);
    return ring;
  }

  private buildVictoryConfetti(): void {
    const colours = [0xf4b942, 0x2d7a4f, 0x8a64d6, 0xd94a38, 0x38bdf8];
    for (let i = 0; i < 42; i++) {
      const bit = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.24, 0.06),
        new THREE.MeshBasicMaterial({ color: colours[i % colours.length] })
      );
      bit.position.set(
        (Math.random() - 0.5) * 14,
        1.5 + Math.random() * 6,
        SCHOOL_GATE_Z + (Math.random() - 0.5) * 6
      );
      this.confettiGroup.add(bit);
    }
    this.confettiGroup.visible = false;
  }

  setVictoryCelebration(active: boolean): void {
    this.confettiGroup.visible = active;
  }

  setGearPacked(packed: boolean): void {
    this.playerHatGroup.visible = packed;
    this.playerBackpack.visible = packed;
    if (packed) {
      this.hatBounceTimer = 0.9;
    }
  }

  setWalkTargetIndicator(target: THREE.Vector3 | null): void {
    if (!target) {
      this.targetRing.visible = false;
      return;
    }
    this.targetRing.visible = true;
    this.targetRing.position.set(target.x, 0.06, target.z);
  }

  setQuestMarkers(slots: ActiveQuestSlot[]): void {
    // Clear previous run props
    while (this.questPropsGroup.children.length > 0) {
      this.questPropsGroup.remove(this.questPropsGroup.children[0]);
    }
    this.questMarkers.length = 0;
    this.animatedProps.length = 0;

    for (const slot of slots) {
      const group = new THREE.Group();
      group.position.set(0, 0, slot.z);

      // Subtle glowing safety-encounter ring on footpath
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf4b942,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.95, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      group.add(ring);

      // Floating diamond encounter marker on kerbside
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({
          color: 0xf4b942,
          emissive: 0xd98a00,
          emissiveIntensity: 0.45,
        })
      );
      beacon.position.set(-2.9, 2.2, 0);
      group.add(beacon);

      // Add thematic 3D prop matching the randomly chosen quest!
      this.attachQuestProp(group, slot.quest.id);

      this.questPropsGroup.add(group);
      this.questMarkers.push({ slotIndex: slot.slotIndex, group, ringMat, beacon });
    }
  }

  markQuestCompleted(slotIndex: number): void {
    const m = this.questMarkers.find((item) => item.slotIndex === slotIndex);
    if (!m) return;
    m.ringMat.color.setHex(0x2d7a4f);
    m.ringMat.opacity = 0.38;
    m.beacon.visible = false;
  }

  private attachQuestProp(parent: THREE.Group, questId: QuestId): void {
    switch (questId) {
      case '01-stranger-lure': {
        const car = this.makeMiniPropCar(0x3b4252);
        car.position.set(5.4, 0, 0.5);
        car.rotation.y = Math.PI / 2;
        parent.add(car);
        const figure = this.makeMiniPerson(0x475569);
        figure.position.set(3.8, 0, -0.4);
        parent.add(figure);
        break;
      }
      case '02-magpie-swoop': {
        const bird = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.22, 0.65),
          new THREE.MeshStandardMaterial({ color: 0x111827 })
        );
        const patch = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.12, 0.28),
          new THREE.MeshStandardMaterial({ color: 0xffffff })
        );
        patch.position.y = 0.1;
        const wings = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.08, 0.3),
          new THREE.MeshStandardMaterial({ color: 0x111827 })
        );
        bird.add(body, patch, wings);
        bird.position.set(2.5, 4.4, 0);
        parent.add(bird);
        this.animatedProps.push({
          update: (t) => {
            bird.position.x = Math.cos(t * 2.2) * 3.2;
            bird.position.z = Math.sin(t * 2.2) * 2.4;
            bird.position.y = 3.6 + Math.sin(t * 4.4) * 0.7;
            bird.rotation.y = -t * 2.2;
          },
        });
        break;
      }
      case '03-driveway-reversing': {
        const car = this.makeMiniPropCar(0x2b6cb0, true);
        car.position.set(5.8, 0, 0);
        parent.add(car);
        this.animatedProps.push({
          update: (t) => {
            car.position.x = 5.4 + Math.sin(t * 2.2) * 0.55;
          },
        });
        break;
      }
      case '04-fake-pickup': {
        const car = this.makeMiniPropCar(0x94a3b8);
        car.position.set(5.2, 0, 0);
        car.rotation.y = Math.PI / 2;
        parent.add(car);
        break;
      }
      case '05-brown-snake': {
        const snake = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: 0x7c5329, roughness: 0.6 });
        for (let i = 0; i < 6; i++) {
          const seg = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), mat);
          seg.position.set(3.5 + i * 0.26, 0.12, Math.sin(i * 1.1) * 0.25);
          snake.add(seg);
        }
        parent.add(snake);
        this.animatedProps.push({
          update: (t) => {
            snake.position.z = Math.sin(t * 3.5) * 0.22;
          },
        });
        break;
      }
      case '06-loose-dog': {
        const dog = new THREE.Group();
        const fur = new THREE.MeshStandardMaterial({ color: 0xb97a3d });
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.42), fur);
        body.position.y = 0.55;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.35, 0.36), fur);
        head.position.set(-0.52, 0.82, 0);
        dog.add(body, head);
        dog.position.set(3.8, 0, 0);
        parent.add(dog);
        this.animatedProps.push({
          update: (t) => {
            dog.position.y = Math.abs(Math.sin(t * 6)) * 0.25;
          },
        });
        break;
      }
      case '07-fallen-powerline': {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.2, 5.2, 8),
          new THREE.MeshStandardMaterial({ color: 0x5c4632 })
        );
        pole.position.set(4.8, 2.6, -1.2);
        parent.add(pole);

        const wire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 4.6, 6),
          new THREE.MeshStandardMaterial({ color: 0x182028 })
        );
        wire.position.set(4.1, 1.8, 0);
        wire.rotation.z = 0.65;
        parent.add(wire);

        const spark = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32, 0),
          new THREE.MeshBasicMaterial({ color: 0xffe066 })
        );
        spark.position.set(3.0, 0.35, 0.2);
        parent.add(spark);
        this.animatedProps.push({
          update: (t) => {
            spark.visible = Math.sin(t * 22) > -0.15;
            spark.rotation.y = t * 8;
          },
        });
        break;
      }
      case '08-school-bus-blindspot': {
        const bus = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 2.2, 7.4),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc })
        );
        body.position.y = 1.4;
        body.castShadow = true;
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(2.25, 0.65, 7.44),
          new THREE.MeshStandardMaterial({ color: 0x009ed7 })
        );
        stripe.position.y = 0.85;
        bus.add(body, stripe);
        bus.position.set(5.4, 0, -1.2);
        parent.add(bus);
        break;
      }
    }
  }

  private makeMiniPropCar(colourHex: number, reverseGlow = false): THREE.Group {
    const car = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colourHex, roughness: 0.4 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.8, 1.75), mat);
    base.position.y = 0.65;
    base.castShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.62, 1.55), mat);
    top.position.y = 1.32;
    car.add(base, top);

    if (reverseGlow) {
      const rev = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.25, 1.4),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffffff,
          emissiveIntensity: 2.2,
        })
      );
      rev.position.set(-1.92, 0.72, 0);
      car.add(rev);
    }
    return car;
  }

  private makeMiniPerson(shirtHex: number): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 1.15, 0.34),
      new THREE.MeshStandardMaterial({ color: shirtHex })
    );
    body.position.y = 0.82;
    body.castShadow = true;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xe8be98 })
    );
    head.position.y = 1.64;
    g.add(body, head);
    return g;
  }

  getStreetNameForZ(z: number): string {
    if (z > -6) return 'Home Front Porch';
    if (z > -56) return 'Crandon Rd / Oxford St';
    if (z > -92) return 'Epping Station Plaza';
    if (z > -124) return 'Pembroke St (Zebra Crossing)';
    if (z > -162) return 'Epping Oval Parkland';
    if (z > -195) return 'Devlins Creek Bushland Path';
    if (z > -244) return 'Norfolk Rd — 40 km/h School Zone';
    return 'Epping Public School Gate';
  }

  resetPlayer(): void {
    this.playerGroup.position.set(0, 0, 0);
    this.playerGroup.rotation.y = 0;
    this.walkPhase = 0;
    this.setWalkTargetIndicator(null);
    this.setVictoryCelebration(false);
    this.updateCamera(1);
  }

  update(dt: number, isMoving: boolean, moveDirX: number, moveDirZ: number): void {
    this.elapsedTime += dt;

    // Animate Dad & school teacher friendly waves
    this.dadArm.rotation.z = 2.6 + Math.sin(this.elapsedTime * 5.2) * 0.32;
    this.teacherArm.rotation.z = 2.6 + Math.sin(this.elapsedTime * 4.5 + 1) * 0.32;

    // Flash NSW Zebra & 40 km/h School Zone amber beacons
    const pulse = Math.sin(this.elapsedTime * 6.5) > 0 ? 1.85 : 0.25;
    for (const mat of this.flashingBeacons) {
      mat.emissiveIntensity = pulse;
    }

    // Bob quest encounter diamonds & props
    for (const m of this.questMarkers) {
      if (m.beacon.visible) {
        m.beacon.rotation.y = this.elapsedTime * 2.2;
        m.beacon.position.y = 2.15 + Math.sin(this.elapsedTime * 3.4 + m.slotIndex) * 0.24;
      }
    }
    for (const prop of this.animatedProps) {
      prop.update(this.elapsedTime);
    }

    // Pulse click-to-walk target ring
    if (this.targetRing.visible) {
      const s = 1 + Math.sin(this.elapsedTime * 6) * 0.14;
      this.targetRing.scale.set(s, s, 1);
    }

    // Hat bounce celebration when Dad's checklist is confirmed
    if (this.hatBounceTimer > 0) {
      this.hatBounceTimer = Math.max(0, this.hatBounceTimer - dt);
      this.playerHatGroup.position.y = 1.88 + Math.sin(this.hatBounceTimer * Math.PI * 3) * 0.14;
    } else {
      this.playerHatGroup.position.y = 1.88;
    }

    // Player walking animation & smooth orientation
    if (isMoving) {
      this.walkPhase += dt * 11;
      const swing = Math.sin(this.walkPhase) * 0.62;
      this.playerLeftLeg.rotation.x = swing;
      this.playerRightLeg.rotation.x = -swing;
      this.playerLeftArm.rotation.x = -swing * 0.7;
      this.playerRightArm.rotation.x = swing * 0.7;
      this.playerGroup.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.08;

      // Avatar faces -Z when rotation.y === 0
      const targetYaw = Math.atan2(-moveDirX, -moveDirZ);
      let diff = targetYaw - this.playerGroup.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerGroup.rotation.y += diff * Math.min(1, dt * 12);
    } else {
      this.playerLeftLeg.rotation.x *= 0.82;
      this.playerRightLeg.rotation.x *= 0.82;
      this.playerLeftArm.rotation.x *= 0.82;
      this.playerRightArm.rotation.x *= 0.82;
      this.playerGroup.position.y = 0;
    }

    // Victory confetti drift
    if (this.confettiGroup.visible) {
      this.confettiGroup.children.forEach((child, idx) => {
        child.rotation.x += dt * 2.8;
        child.rotation.y += dt * 3.1;
        child.position.y -= dt * (1.2 + (idx % 3) * 0.4);
        if (child.position.y < 0.3) {
          child.position.y = 7.5;
        }
      });
    }

    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    const p = this.playerGroup.position;
    // Warm, readable quarter-view isometric follow camera
    const desiredPos = new THREE.Vector3(p.x * 0.55 + 12.5, 16.5, p.z + 15.5);
    const lerpFactor = Math.min(1, dt * 6.5);
    this.camera.position.lerp(desiredPos, lerpFactor);
    this.camera.lookAt(p.x * 0.45, 1.0, p.z - 4.2);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
