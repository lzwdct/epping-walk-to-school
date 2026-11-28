export type GamePhase =
  | 'title'
  | 'playing'
  | 'cutscene'
  | 'choice'
  | 'fail'
  | 'victory';

export type QuestId =
  | '01-stranger-lure'
  | '02-magpie-swoop'
  | '03-driveway-reversing'
  | '04-fake-pickup'
  | '05-brown-snake'
  | '06-loose-dog'
  | '07-fallen-powerline'
  | '08-school-bus-blindspot';

export type CutsceneId = '00-dad-checklist' | QuestId;

export interface SafetyQuest {
  id: QuestId;
  title: string;
  badgeName: string;
  badgeIcon: string;
  speaker: string;
  cutsceneNarration: string;
  promptQuestion: string;
  safeChoice: string;
  safeFeedback: string;
  unsafeChoice: string;
  failTitle: string;
  failReason: string;
  nswRule: string;
}

export interface ActiveQuestSlot {
  slotIndex: number;
  z: number;
  quest: SafetyQuest;
  preloaded: boolean;
  triggered: boolean;
  completed: boolean;
}

export interface RoadConfig {
  id: string;
  name: string;
  z: number;
  halfWidth: number;
  hasZebraCrossing: boolean;
  zebraHalfWidth: number;
  isSchoolZone: boolean;
  speedLimitMps: number;
  spawnIntervalSec: number;
}

export interface RoadStatus {
  nearRoad: RoadConfig | null;
  onZebra: boolean;
  carsYielding: boolean;
  alertType: 'none' | 'danger' | 'zebra' | 'school-zone';
  alertIcon: string;
  alertText: string;
}

export interface CutsceneDescriptor {
  id: CutsceneId;
  tag: string;
  speaker: string;
  subtitle: string;
  durationSec: number;
}

export interface FailLesson {
  title: string;
  reason: string;
  nswRule: string;
}
