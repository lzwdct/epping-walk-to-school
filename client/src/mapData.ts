import type {
  CrossingDef,
  RoadSegment,
  TrafficLaneDef,
  Vec2,
  WalkCorridor
} from './types';

/**
 * REAL EPPING NSW 2121 MULTI-TURN STREET GEOMETRY
 * Compass convention:
 *   North = -Z
 *   South = +Z
 *   East  = +X
 *   West  = -X
 */

export const HOME_SPAWN: Vec2 = { x: 68, z: 68.2 };
export const HOME_FACING = Math.PI; // Facing North (-Z) towards Oxford St

export const SCHOOL_GATE_POS: Vec2 = { x: 31.8, z: -136 };
export const SCHOOL_GOAL_BOX = {
  minX: 28.0,
  maxX: 35.2,
  minZ: -140.5,
  maxZ: -131.5
};

/**
 * Union of overlapping axis-aligned footpaths & crossings.
 * Keeps player smoothly on valid walking terrain without wall-clipping.
 */
export const WALK_CORRIDORS: WalkCorridor[] = [
  // Home front garden path leading from verandah to Oxford St footpath
  { id: 'home-path', minX: 65.2, maxX: 70.8, minZ: 60.0, maxZ: 70.2 },
  // Leg 1: Oxford St south footpath heading West (includes unmarked side-street crossing at x=20..28)
  { id: 'oxford-footpath', minX: -2.4, maxX: 70.8, minZ: 59.8, maxZ: 64.2 },
  // Leg 2a: Pembroke St northbound footpath (includes Pembroke Zebra Crossing at z=16..24)
  { id: 'pembroke-north', minX: -2.4, maxX: 2.4, minZ: -24.4, maxZ: 64.2 },
  // Leg 2b: Pembroke St eastbound Jacaranda footpath
  { id: 'pembroke-east', minX: -2.4, maxX: 54.4, minZ: -24.4, maxZ: -19.8 },
  // Leg 3 & 4a: Epping Oval / Devlins Creek path + Norfolk Rd East footpath
  { id: 'oval-norfolk-east', minX: 49.6, maxX: 54.4, minZ: -145.0, maxZ: -19.8 },
  // Leg 4b: Norfolk Rd supervised school zebra crossing (East -> West)
  { id: 'norfolk-crossing', minX: 31.5, maxX: 54.4, minZ: -139.2, maxZ: -132.8 },
  // Leg 4c: Epping Public School gate plaza (West side of Norfolk Rd)
  { id: 'school-plaza', minX: 28.2, maxX: 38.4, minZ: -143.0, maxZ: -129.0 }
];

/**
 * Paved asphalt roadways rendered in 3D & minimap.
 */
export const ROAD_SEGMENTS: RoadSegment[] = [
  // Oxford Street main carriageway (runs East-West north of footpath)
  {
    id: 'oxford-st',
    name: 'Oxford St',
    x: 34,
    z: 55.5,
    width: 8.6,
    length: 84,
    orientation: 'EW',
    hasLaneLines: true
  },
  // Oxford St unmarked side-street (runs North-South at x = 24)
  {
    id: 'oxford-sidestreet',
    name: 'Oxford Side St',
    x: 24,
    z: 66,
    width: 8.0,
    length: 62,
    orientation: 'NS',
    hasLaneLines: true
  },
  // Pembroke Street East-West crossing road (at z = 20, Zebra Crossing!)
  {
    id: 'pembroke-cross-rd',
    name: 'Pembroke St Crossing',
    x: 12,
    z: 20,
    width: 8.4,
    length: 66,
    orientation: 'EW',
    hasLaneLines: true
  },
  // Pembroke Street Northbound carriageway (east of northbound footpath)
  {
    id: 'pembroke-st-ns',
    name: 'Pembroke St',
    x: -7.5,
    z: 18,
    width: 7.4,
    length: 86,
    orientation: 'NS',
    hasLaneLines: true
  },
  // Pembroke Street Eastbound carriageway (north of eastbound footpath)
  {
    id: 'pembroke-st-ew',
    name: 'Pembroke St',
    x: 24,
    z: -29.0,
    width: 8.2,
    length: 66,
    orientation: 'EW',
    hasLaneLines: true
  },
  // Norfolk Road 40 km/h NSW School Zone (runs North-South at x = 44)
  {
    id: 'norfolk-rd',
    name: 'Norfolk Rd',
    x: 44,
    z: -124,
    width: 10.0,
    length: 88,
    orientation: 'NS',
    hasLaneLines: true
  }
];

/**
 * Road crossings with approach zones (for HUD alerts + car yielding)
 * and hazard zones (for collision checks).
 */
export const CROSSINGS: CrossingDef[] = [
  {
    id: 'oxford-unmarked',
    name: 'Unmarked Oxford St Side-Street',
    type: 'unmarked',
    x: 24,
    z: 62,
    width: 8.0,
    depth: 4.4,
    roadAxis: 'NS',
    approachBox: { minX: 16.5, maxX: 31.5, minZ: 58.5, maxZ: 65.5 },
    hazardBox: { minX: 19.8, maxX: 28.2, minZ: 59.5, maxZ: 64.5 }
  },
  {
    id: 'pembroke-zebra',
    name: 'Pembroke St Zebra Crossing',
    type: 'zebra',
    x: 0,
    z: 20,
    width: 4.8,
    depth: 8.4,
    roadAxis: 'EW',
    approachBox: { minX: -4.2, maxX: 4.2, minZ: 12.2, maxZ: 27.8 },
    hazardBox: { minX: -2.6, maxX: 2.6, minZ: 15.8, maxZ: 24.2 }
  },
  {
    id: 'norfolk-zebra',
    name: 'Norfolk Rd Supervised School Crossing',
    type: 'supervised-zebra',
    x: 44,
    z: -136,
    width: 10.0,
    depth: 6.0,
    roadAxis: 'NS',
    approachBox: { minX: 35.0, maxX: 54.5, minZ: -141.5, maxZ: -130.5 },
    hazardBox: { minX: 38.8, maxX: 49.2, minZ: -139.0, maxZ: -133.0 }
  }
];

/**
 * Live Australian LEFT-HAND DRIVE traffic lanes.
 * Verify LHD geometry:
 *  - Northbound (-Z): left side is WEST (smaller X)
 *  - Southbound (+Z): left side is EAST (larger X)
 *  - Eastbound  (+X): left side is NORTH (smaller Z)
 *  - Westbound  (-X): left side is SOUTH (larger Z)
 */
export const TRAFFIC_LANES: TrafficLaneDef[] = [
  // 1. Oxford St Unmarked Side-Street (NO yielding — player MUST Stop, Look, Listen, Think!)
  {
    id: 'oxford-side-nb',
    roadId: 'oxford-sidestreet',
    axis: 'NS',
    direction: -1, // North (-Z) -> West lane (x = 22.0)
    fixedCoord: 22.0,
    startCoord: 94,
    endCoord: 36,
    speed: 9.2,
    vehicleCount: 2
  },
  {
    id: 'oxford-side-sb',
    roadId: 'oxford-sidestreet',
    axis: 'NS',
    direction: 1, // South (+Z) -> East lane (x = 26.0)
    fixedCoord: 26.0,
    startCoord: 36,
    endCoord: 94,
    speed: 8.6,
    vehicleCount: 2
  },
  // 2. Oxford St background visual traffic (North of player's footpath, adds Sydney life!)
  {
    id: 'oxford-main-wb',
    roadId: 'oxford-st',
    axis: 'EW',
    direction: -1, // West (-X) -> South lane (z = 57.5)
    fixedCoord: 57.5,
    startCoord: 74,
    endCoord: -6,
    speed: 10.5,
    vehicleCount: 2,
    allowBus: true
  },
  {
    id: 'oxford-main-eb',
    roadId: 'oxford-st',
    axis: 'EW',
    direction: 1, // East (+X) -> North lane (z = 53.5)
    fixedCoord: 53.5,
    startCoord: -6,
    endCoord: 74,
    speed: 11.0,
    vehicleCount: 2
  },
  // 3. Pembroke St Zebra Crossing road (cars smoothly decelerate, light brake lights & STOP for player!)
  {
    id: 'pembroke-eb',
    roadId: 'pembroke-cross-rd',
    axis: 'EW',
    direction: 1, // East (+X) -> North lane (z = 18.0)
    fixedCoord: 18.0,
    startCoord: -20,
    endCoord: 44,
    speed: 8.8,
    vehicleCount: 2,
    yieldCrossingId: 'pembroke-zebra',
    stopLineCoord: -4.8,
    allowBus: true
  },
  {
    id: 'pembroke-wb',
    roadId: 'pembroke-cross-rd',
    axis: 'EW',
    direction: -1, // West (-X) -> South lane (z = 22.0)
    fixedCoord: 22.0,
    startCoord: 44,
    endCoord: -20,
    speed: 8.4,
    vehicleCount: 2,
    yieldCrossingId: 'pembroke-zebra',
    stopLineCoord: 4.8
  },
  // 4. Norfolk Rd 40 km/h NSW School Zone (slower 40 km/h speed, yields to Supervised School Zebra Crossing!)
  {
    id: 'norfolk-nb',
    roadId: 'norfolk-rd',
    axis: 'NS',
    direction: -1, // North (-Z) -> West lane (x = 41.5)
    fixedCoord: 41.5,
    startCoord: -82,
    endCoord: -164,
    speed: 6.4,
    vehicleCount: 2,
    yieldCrossingId: 'norfolk-zebra',
    stopLineCoord: -130.5
  },
  {
    id: 'norfolk-sb',
    roadId: 'norfolk-rd',
    axis: 'NS',
    direction: 1, // South (+Z) -> East lane (x = 46.5)
    fixedCoord: 46.5,
    startCoord: -164,
    endCoord: -82,
    speed: 6.2,
    vehicleCount: 2,
    yieldCrossingId: 'norfolk-zebra',
    stopLineCoord: -141.5
  }
];

/**
 * Route guide polyline waypoints from Home -> Epping Public School Gate
 * Used for golden sidewalk guide chevrons & minimap path line.
 */
export const ROUTE_WAYPOINTS: Vec2[] = [
  { x: 68, z: 68 },
  { x: 68, z: 62 },
  { x: 0, z: 62 },
  { x: 0, z: -22 },
  { x: 52, z: -22 },
  { x: 52, z: -136 },
  { x: 32, z: -136 }
];

export function isInsideCorridor(x: number, z: number, c: WalkCorridor): boolean {
  return x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ;
}

/**
 * Projects any 2D position cleanly onto the union of walkable footpaths & crossings.
 */
export function clampToWalkable(x: number, z: number): Vec2 {
  for (const c of WALK_CORRIDORS) {
    if (isInsideCorridor(x, z, c)) {
      return { x, z };
    }
  }

  let bestX = x;
  let bestZ = z;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const c of WALK_CORRIDORS) {
    const cx = Math.max(c.minX, Math.min(c.maxX, x));
    const cz = Math.max(c.minZ, Math.min(c.maxZ, z));
    const dx = x - cx;
    const dz = z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestX = cx;
      bestZ = cz;
    }
  }

  return { x: bestX, z: bestZ };
}

export function getLegLabelForPos(pos: Vec2): string {
  if (pos.x > 62 && pos.z > 64.2) return 'Home — Crandon Rd / Oxford St East';
  if (pos.z > 52) return 'Leg 1 — Oxford St & Epping Town Centre';
  if (pos.x < 46 && pos.z > -32) return 'Leg 2 — Pembroke St & Epping Station';
  if (pos.z > -88) return 'Leg 3 — Epping Oval & Devlins Creek';
  return 'Leg 4 — Norfolk Rd 40 km/h School Zone';
}
