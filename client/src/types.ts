export interface Vec2 {
  x: number;
  z: number;
}

export interface WalkCorridor {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoadSegment {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  length: number;
  orientation: 'EW' | 'NS';
  hasLaneLines?: boolean;
}

export interface CrossingDef {
  id: string;
  name: string;
  type: 'unmarked' | 'zebra' | 'supervised-zebra';
  x: number;
  z: number;
  width: number;
  depth: number;
  roadAxis: 'NS' | 'EW';
  approachBox: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  hazardBox: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
}

export interface TrafficLaneDef {
  id: string;
  roadId: string;
  axis: 'NS' | 'EW';
  /** Direction along axis: -1 for North (-Z) or West (-X), +1 for South (+Z) or East (+X) */
  direction: 1 | -1;
  /** Fixed coordinate on perpendicular axis */
  fixedCoord: number;
  startCoord: number;
  endCoord: number;
  speed: number;
  vehicleCount: number;
  /** Optional crossing this lane must yield to */
  yieldCrossingId?: string;
  /** Stop line coordinate along travel axis when yielding */
  stopLineCoord?: number;
  allowBus?: boolean;
}

export interface VehicleTelemetry {
  id: string;
  x: number;
  z: number;
  heading: number;
  isBus: boolean;
  braking: boolean;
  speed: number;
}

export type GameModeId = 'sunny' | 'storm' | 'magpie-chaos' | 'speedrun';

export interface ScenarioChoice {
  label: string;
  isSafe: boolean;
  feedbackTitle: string;
  feedbackBody: string;
}

export interface ScenarioDef {
  id: string;
  order: number;
  legName: string;
  badgeName: string;
  badgeIcon: string;
  title: string;
  speaker: string;
  videoFile: string;
  subtitleLines: string[];
  narrationText: string;
  promptQuestion: string;
  choices: ScenarioChoice[];
  triggerPos: Vec2;
  triggerRadius: number;
  accentColor: string;
  storybookTheme:
    | 'porch'
    | 'driveway'
    | 'stranger'
    | 'unmarked'
    | 'zebra'
    | 'scooter'
    | 'magpie'
    | 'snake'
    | 'bus';
  isIntroChecklist?: boolean;
}

export interface ActiveQuestState {
  scenario: ScenarioDef;
  completed: boolean;
}

export type GamePhase =
  | 'title'
  | 'walking'
  | 'cutscene'
  | 'choice'
  | 'lesson'
  | 'victory';

export interface MinimapSnapshot {
  playerPos: Vec2;
  playerHeading: number;
  activeQuests: ActiveQuestState[];
  checklistDone: boolean;
  vehicles: VehicleTelemetry[];
  trainZ: number;
  elapsedSec: number;
  stars: { x: number; z: number; kind: 'star' | 'gem' }[];
  photoSpots: { x: number; z: number; snapped: boolean }[];
}
