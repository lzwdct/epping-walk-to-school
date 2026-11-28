import * as THREE from 'three';
import type { FailLesson, RoadConfig, RoadStatus } from './types';

export const ROADS: readonly RoadConfig[] = [
  {
    id: 'road-1-crandon',
    name: 'Crandon Rd / Oxford St',
    z: -46,
    halfWidth: 4.5,
    hasZebraCrossing: false,
    zebraHalfWidth: 0,
    isSchoolZone: false,
    speedLimitMps: 13.0,
    spawnIntervalSec: 3.1,
  },
  {
    id: 'road-2-pembroke',
    name: 'Pembroke St',
    z: -112,
    halfWidth: 5.0,
    hasZebraCrossing: true,
    zebraHalfWidth: 3.2,
    isSchoolZone: false,
    speedLimitMps: 12.2,
    spawnIntervalSec: 2.9,
  },
  {
    id: 'road-3-norfolk',
    name: 'Norfolk Rd (40 km/h School Zone)',
    z: -228,
    halfWidth: 5.0,
    hasZebraCrossing: true,
    zebraHalfWidth: 3.2,
    isSchoolZone: true,
    speedLimitMps: 8.8,
    spawnIntervalSec: 3.4,
  },
];

type VehicleKind = 'sedan' | 'suv' | 'bus';

interface Vehicle {
  road: RoadConfig;
  dir: 1 | -1; // +1 = East (+X, North lane), -1 = West (-X, South lane) — AU Left-Hand Drive
  laneZ: number;
  kind: VehicleKind;
  halfLength: number;
  halfWidth: number;
  x: number;
  speed: number;
  maxSpeed: number;
  mesh: THREE.Group;
  brakeMat: THREE.MeshStandardMaterial;
  wheels: THREE.Mesh[];
}

const SEDAN_COLOURS = [0xd94a38, 0x2b6cb0, 0xf1f5f9, 0x2f855a, 0x64748b, 0xd97706];
const SUV_COLOURS = [0x1e3a5f, 0x3b6e5c, 0xe8e1d5, 0x475569];
const ROAD_SPAN_X = 56;

export class TrafficSystem {
  private readonly group = new THREE.Group();
  private readonly vehicles: Vehicle[] = [];
  private readonly spawnTimers = new Map<string, number>();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.reset();
  }

  reset(): void {
    for (const v of this.vehicles) {
      this.group.remove(v.mesh);
    }
    this.vehicles.length = 0;
    this.spawnTimers.clear();

    // Pre-seed each road with well-spaced Australian left-hand drive vehicles
    for (const road of ROADS) {
      this.spawnTimers.set(`${road.id}:1`, 0.8 + Math.random() * 1.2);
      this.spawnTimers.set(`${road.id}:-1`, 1.4 + Math.random() * 1.4);

      this.spawnVehicle(road, 1, -28 + Math.random() * 10);
      this.spawnVehicle(road, 1, 14 + Math.random() * 10);
      this.spawnVehicle(road, -1, 26 - Math.random() * 10);
      this.spawnVehicle(road, -1, -16 - Math.random() * 10);
    }
  }

  private createVehicleMesh(kind: VehicleKind): {
    mesh: THREE.Group;
    brakeMat: THREE.MeshStandardMaterial;
    wheels: THREE.Mesh[];
    halfLength: number;
    halfWidth: number;
  } {
    const mesh = new THREE.Group();
    const wheels: THREE.Mesh[] = [];
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0x330000,
      emissiveIntensity: 0.4,
    });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff8cc,
      emissive: 0xffe588,
      emissiveIntensity: 0.8,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x9ecae8,
      roughness: 0.15,
      metalness: 0.15,
    });
    const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.85 });

    let halfLength = 2.1;
    let halfWidth = 0.96;

    if (kind === 'bus') {
      halfLength = 4.25;
      halfWidth = 1.15;

      // Iconic NSW Sydney white/blue/yellow bus livery
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(8.4, 2.35, 2.25),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
      );
      body.position.y = 1.55;
      body.castShadow = true;
      body.receiveShadow = true;
      mesh.add(body);

      const blueStripe = new THREE.Mesh(
        new THREE.BoxGeometry(8.44, 0.65, 2.28),
        new THREE.MeshStandardMaterial({ color: 0x009ed7, roughness: 0.45 })
      );
      blueStripe.position.y = 0.85;
      mesh.add(blueStripe);

      const goldStripe = new THREE.Mesh(
        new THREE.BoxGeometry(8.45, 0.2, 2.29),
        new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.4 })
      );
      goldStripe.position.y = 1.24;
      mesh.add(goldStripe);

      const windows = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.88, 2.3), glassMat);
      windows.position.y = 1.96;
      mesh.add(windows);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 2.0), glassMat);
      windshield.position.set(4.19, 1.88, 0);
      mesh.add(windshield);

      const headlights = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 1.85), headlightMat);
      headlights.position.set(4.2, 0.72, 0);
      mesh.add(headlights);

      const brakes = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 1.85), brakeMat);
      brakes.position.set(-4.2, 0.85, 0);
      mesh.add(brakes);

      this.addWheels(mesh, wheels, tyreMat, [-2.75, 2.75], 1.12, 0.44);
    } else if (kind === 'suv') {
      halfLength = 2.35;
      halfWidth = 1.0;
      const colour = SUV_COLOURS[Math.floor(Math.random() * SUV_COLOURS.length)];
      const bodyMat = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.4 });

      const lower = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.92, 1.96), bodyMat);
      lower.position.y = 0.76;
      lower.castShadow = true;
      mesh.add(lower);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.78, 1.78), bodyMat);
      cabin.position.set(-0.25, 1.56, 0);
      cabin.castShadow = true;
      mesh.add(cabin);

      const windows = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.56, 1.82), glassMat);
      windows.position.set(-0.25, 1.56, 0);
      mesh.add(windows);

      const headlights = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 1.56), headlightMat);
      headlights.position.set(2.33, 0.8, 0);
      mesh.add(headlights);

      const brakes = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 1.56), brakeMat);
      brakes.position.set(-2.33, 0.84, 0);
      mesh.add(brakes);

      this.addWheels(mesh, wheels, tyreMat, [-1.45, 1.45], 0.98, 0.38);
    } else {
      halfLength = 2.1;
      halfWidth = 0.94;
      const colour = SEDAN_COLOURS[Math.floor(Math.random() * SEDAN_COLOURS.length)];
      const bodyMat = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.38 });

      const lower = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.76, 1.84), bodyMat);
      lower.position.y = 0.65;
      lower.castShadow = true;
      mesh.add(lower);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.66, 1.62), bodyMat);
      cabin.position.set(-0.18, 1.32, 0);
      cabin.castShadow = true;
      mesh.add(cabin);

      const windows = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.48, 1.66), glassMat);
      windows.position.set(-0.18, 1.32, 0);
      mesh.add(windows);

      const headlights = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 1.48), headlightMat);
      headlights.position.set(2.08, 0.68, 0);
      mesh.add(headlights);

      const brakes = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 1.48), brakeMat);
      brakes.position.set(-2.08, 0.7, 0);
      mesh.add(brakes);

      this.addWheels(mesh, wheels, tyreMat, [-1.32, 1.32], 0.92, 0.34);
    }

    return { mesh, brakeMat, wheels, halfLength, halfWidth };
  }

  private addWheels(
    parent: THREE.Group,
    wheels: THREE.Mesh[],
    mat: THREE.Material,
    xs: number[],
    zOffset: number,
    radius: number
  ): void {
    const geom = new THREE.CylinderGeometry(radius, radius, 0.26, 14);
    geom.rotateX(Math.PI / 2);
    for (const x of xs) {
      for (const side of [-1, 1]) {
        const wheel = new THREE.Mesh(geom, mat);
        wheel.position.set(x, radius, side * zOffset);
        parent.add(wheel);
        wheels.push(wheel);
      }
    }
  }

  private spawnVehicle(road: RoadConfig, dir: 1 | -1, startX?: number): void {
    // AU Left-Hand Drive: Eastbound (+X) uses North (-Z) lane; Westbound (-X) uses South (+Z) lane
    const laneZ = dir === 1 ? road.z - 2.1 : road.z + 2.1;
    const x = startX !== undefined ? startX : dir === 1 ? -ROAD_SPAN_X : ROAD_SPAN_X;

    // Avoid spawning on top of another vehicle in the same lane
    for (const existing of this.vehicles) {
      if (existing.road.id === road.id && existing.dir === dir) {
        if (Math.abs(existing.x - x) < 12) return;
      }
    }

    const roll = Math.random();
    let kind: VehicleKind = 'sedan';
    if (road.isSchoolZone && roll < 0.24) {
      kind = 'bus';
    } else if (!road.isSchoolZone && road.hasZebraCrossing && roll < 0.16) {
      kind = 'bus';
    } else if (roll < 0.52) {
      kind = 'suv';
    }

    const { mesh, brakeMat, wheels, halfLength, halfWidth } = this.createVehicleMesh(kind);
    mesh.position.set(x, 0, laneZ);
    mesh.rotation.y = dir === 1 ? 0 : Math.PI;
    this.group.add(mesh);

    const speedJitter = 0.88 + Math.random() * 0.22;
    const maxSpeed = road.speedLimitMps * (kind === 'bus' ? 0.84 : speedJitter);

    this.vehicles.push({
      road,
      dir,
      laneZ,
      kind,
      halfLength,
      halfWidth,
      x,
      speed: maxSpeed,
      maxSpeed,
      mesh,
      brakeMat,
      wheels,
    });
  }

  update(
    dt: number,
    playerPos: THREE.Vector3
  ): { status: RoadStatus; collision: FailLesson | null } {
    // Spawn fresh vehicles per lane
    for (const road of ROADS) {
      for (const dir of [1, -1] as const) {
        const key = `${road.id}:${dir}`;
        const next = (this.spawnTimers.get(key) ?? 2) - dt;
        if (next <= 0) {
          this.spawnVehicle(road, dir);
          this.spawnTimers.set(key, road.spawnIntervalSec * (0.78 + Math.random() * 0.55));
        } else {
          this.spawnTimers.set(key, next);
        }
      }
    }

    // Evaluate road proximity & Zebra Crossing pedestrian presence
    let nearRoad: RoadConfig | null = null;
    let onZebra = false;
    let carsYielding = false;

    for (const road of ROADS) {
      const distZ = Math.abs(playerPos.z - road.z);
      if (distZ <= road.halfWidth + 8.5) {
        nearRoad = road;
        if (
          road.hasZebraCrossing &&
          Math.abs(playerPos.x) <= road.zebraHalfWidth + 0.4 &&
          distZ <= road.halfWidth + 2.6
        ) {
          onZebra = true;
        }
        break;
      }
    }

    // Update every vehicle
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      let targetSpeed = v.maxSpeed;
      let braking = false;

      // 1. Yield for pedestrian on Zebra Crossing (Roads 2 & 3 only!)
      if (v.road.hasZebraCrossing) {
        const pedAtThisZebra =
          Math.abs(playerPos.x) <= v.road.zebraHalfWidth + 0.45 &&
          Math.abs(playerPos.z - v.road.z) <= v.road.halfWidth + 2.7;

        if (pedAtThisZebra) {
          // Stop line is 4.9m upstream from crossing centre (x = 0)
          const stopLineX = v.dir === 1 ? -4.9 : 4.9;
          const frontX = v.x + v.dir * v.halfLength;
          const distToStopLine = (stopLineX - frontX) * v.dir;

          if (distToStopLine >= -0.4 && distToStopLine < 19) {
            carsYielding = true;
            braking = true;
            if (distToStopLine <= 0.6) {
              targetSpeed = 0;
            } else {
              // Smooth progressive deceleration towards stop line
              targetSpeed = Math.min(targetSpeed, Math.max(0, (distToStopLine / 14) * v.maxSpeed));
            }
          }
        }
      }

      // 2. Keep safe following distance behind any vehicle ahead in the same lane
      for (const other of this.vehicles) {
        if (other === v || other.road.id !== v.road.id || other.dir !== v.dir) continue;
        const delta = (other.x - v.x) * v.dir;
        if (delta > 0) {
          const bumperGap = delta - v.halfLength - other.halfLength;
          if (bumperGap < 12) {
            if (bumperGap <= 2.6) {
              targetSpeed = 0;
              braking = true;
            } else {
              const followSpeed = Math.min(other.speed, ((bumperGap - 2.4) / 9.5) * v.maxSpeed);
              if (followSpeed < targetSpeed) {
                targetSpeed = followSpeed;
                braking = true;
              }
            }
          }
        }
      }

      // Smooth acceleration / braking physics
      const accel = targetSpeed < v.speed ? 17.0 : 7.5;
      if (v.speed < targetSpeed) {
        v.speed = Math.min(targetSpeed, v.speed + accel * dt);
      } else {
        v.speed = Math.max(targetSpeed, v.speed - accel * dt);
      }

      v.x += v.dir * v.speed * dt;
      v.mesh.position.x = v.x;

      // Spin wheels proportional to speed
      const wheelSpin = (v.speed * dt) / 0.36;
      for (const wheel of v.wheels) {
        wheel.rotation.z -= wheelSpin;
      }

      // Bright red brake lights when yielding or stopped
      const showBrakes = braking || v.speed < 0.8;
      v.brakeMat.emissive.setHex(showBrakes ? 0xff1e1e : 0x330000);
      v.brakeMat.emissiveIntensity = showBrakes ? 1.8 : 0.35;

      // Despawn cleanly past road horizon
      if (Math.abs(v.x) > ROAD_SPAN_X + 8) {
        this.group.remove(v.mesh);
        this.vehicles.splice(i, 1);
      }
    }

    // Check collision between player and moving vehicles on roadway
    let collision: FailLesson | null = null;
    for (const v of this.vehicles) {
      const dz = Math.abs(playerPos.z - v.laneZ);
      const dx = Math.abs(playerPos.x - v.x);
      const inRoadway = Math.abs(playerPos.z - v.road.z) < v.road.halfWidth - 0.3;

      if (inRoadway && dx < v.halfLength + 0.5 && dz < v.halfWidth + 0.42 && v.speed > 0.9) {
        if (!v.road.hasZebraCrossing) {
          collision = {
            title: 'Oops! Unmarked Road Traffic!',
            reason: `You stepped onto ${v.road.name} right in front of an oncoming vehicle! Because there is no Zebra Crossing here, cars do not automatically stop for pedestrians.`,
            nswRule:
              'Transport for NSW Road Safety: On unmarked roads, always Stop at the kerb, Look RIGHT, Look LEFT, Look RIGHT again, Listen, and Think — only cross when there is a big, clear gap!',
          };
        } else if (Math.abs(playerPos.x) > v.road.zebraHalfWidth + 0.45) {
          collision = {
            title: 'Always Use the Zebra Crossing!',
            reason: `You tried to cross ${v.road.name} away from the white Zebra Crossing stripes where drivers aren't expecting pedestrians to step out.`,
            nswRule:
              'NSW Road Rules: Walk straight to the marked Zebra Crossing stripes, wait until approaching cars slow down and stop, then cross briskly while watching both ways.',
          };
        } else {
          collision = {
            title: 'Wait for Cars to Stop First!',
            reason: `Even at a Zebra Crossing on ${v.road.name}, cars need a couple of seconds to slow down and come to a full stop before you step into their lane.`,
            nswRule:
              'Transport for NSW Zebra Crossing Rule: Step up to the kerb on the white stripes, make eye contact with the driver, wait until vehicles actually stop, then walk across!',
          };
        }
        break;
      }
    }

    // Build contextual HUD road safety banner
    let alertType: RoadStatus['alertType'] = 'none';
    let alertIcon = '';
    let alertText = '';

    if (nearRoad) {
      if (!nearRoad.hasZebraCrossing) {
        alertType = 'danger';
        alertIcon = '🛑';
        alertText = 'Unmarked Road — Stop, Look Right, Left, Right! Cars do NOT stop here.';
      } else if (Math.abs(playerPos.x) > nearRoad.zebraHalfWidth + 0.55) {
        alertType = 'danger';
        alertIcon = '⚠️';
        alertText = 'Step back onto the white Zebra Crossing stripes so cars will stop for you!';
      } else if (onZebra && carsYielding) {
        alertType = 'zebra';
        alertIcon = '🦓';
        alertText = 'Zebra Crossing — Cars are slowing & stopping for you. Watch both ways & cross!';
      } else if (nearRoad.isSchoolZone) {
        alertType = 'school-zone';
        alertIcon = '🏫';
        alertText = '40 km/h NSW School Zone — Use the Zebra Crossing ahead to reach school!';
      } else {
        alertType = 'zebra';
        alertIcon = '🦓';
        alertText = `${nearRoad.name} Zebra Crossing — Walk onto the white stripes and wait for cars to stop.`;
      }
    }

    return {
      status: { nearRoad, onZebra, carsYielding, alertType, alertIcon, alertText },
      collision,
    };
  }
}
