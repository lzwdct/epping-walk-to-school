export type HatStyleId =
  | 'navy-school'
  | 'gold-star'
  | 'aussie-cork'
  | 'rainbow-cap';

export type PetTypeId = 'none' | 'puppy' | 'koala' | 'kookaburra';

export type RankGrade = 'S' | 'A' | 'B' | 'C';

export interface CosmeticItem<T extends string> {
  id: T;
  name: string;
  icon: string;
  cost: number;
  desc: string;
}

export interface LeaderboardEntry {
  name: string;
  score: number;
  rank: RankGrade;
  timeSec: number;
  stars: number;
  date: string;
}

export interface SaveData {
  playerName: string;
  bankStars: number;
  selectedHat: HatStyleId;
  selectedPet: PetTypeId;
  leaderboard: LeaderboardEntry[];
}

export interface RunResultSummary {
  save: SaveData;
  rank: RankGrade;
  rankStarBonus: number;
  newlyUnlockedHats: CosmeticItem<HatStyleId>[];
  newlyUnlockedPets: CosmeticItem<PetTypeId>[];
  leaderboardIndex: number; // 0..4 if placed, -1 if outside top 5
}

export const SAVE_STORAGE_KEY = 'epping_safe_walk_save_v2';

export const HAT_CATALOG: CosmeticItem<HatStyleId>[] = [
  {
    id: 'navy-school',
    name: 'Epping Navy Hat',
    icon: '🧢',
    cost: 0,
    desc: 'Classic Epping Public broad-brim sun hat'
  },
  {
    id: 'gold-star',
    name: 'Gold Star Hat',
    icon: '⭐',
    cost: 20,
    desc: 'Shining road safety champion hat'
  },
  {
    id: 'aussie-cork',
    name: 'Aussie Cork Hat',
    icon: '🤠',
    cost: 45,
    desc: 'Outback bush hat with swinging corks'
  },
  {
    id: 'rainbow-cap',
    name: 'Rainbow Cap',
    icon: '🌈',
    cost: 75,
    desc: 'Vibrant Sydney rainbow star cap'
  }
];

export const PET_CATALOG: CosmeticItem<PetTypeId>[] = [
  {
    id: 'none',
    name: 'Solo Walk',
    icon: '🎒',
    cost: 0,
    desc: 'Walk solo to school'
  },
  {
    id: 'puppy',
    name: 'Sunny Puppy',
    icon: '🐶',
    cost: 25,
    desc: 'Loyal golden pup hopping behind you'
  },
  {
    id: 'koala',
    name: 'Gumtree Koala',
    icon: '🐨',
    cost: 55,
    desc: 'Fluffy Aussie koala buddy'
  },
  {
    id: 'kookaburra',
    name: 'Kookaburra',
    icon: '🐦',
    cost: 85,
    desc: 'Laughing kookaburra flutter pal'
  }
];

const DEFAULT_SAVE: SaveData = {
  playerName: 'Henry',
  bankStars: 0,
  selectedHat: 'navy-school',
  selectedPet: 'none',
  leaderboard: []
};

let memoryFallback: SaveData = { ...DEFAULT_SAVE, leaderboard: [] };

export function computeRank(score: number): RankGrade {
  if (score >= 2400) return 'S';
  if (score >= 1750) return 'A';
  if (score >= 1100) return 'B';
  return 'C';
}

export function getRankStarBonus(rank: RankGrade): number {
  if (rank === 'S') return 5;
  if (rank === 'A') return 3;
  return 0;
}

export function isHatUnlocked(hatId: HatStyleId, bankStars: number): boolean {
  const item = HAT_CATALOG.find((h) => h.id === hatId);
  return item ? bankStars >= item.cost : false;
}

export function isPetUnlocked(petId: PetTypeId, bankStars: number): boolean {
  const item = PET_CATALOG.find((p) => p.id === petId);
  return item ? bankStars >= item.cost : false;
}

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, leaderboard: [] };
  }
  const obj = raw as Record<string, unknown>;
  const playerName =
    typeof obj.playerName === 'string' && obj.playerName.trim().length > 0
      ? obj.playerName.trim().slice(0, 16)
      : 'Henry';
  const bankStars =
    typeof obj.bankStars === 'number' && Number.isFinite(obj.bankStars) && obj.bankStars >= 0
      ? Math.floor(obj.bankStars)
      : 0;

  const validHat = HAT_CATALOG.some((h) => h.id === obj.selectedHat)
    ? (obj.selectedHat as HatStyleId)
    : 'navy-school';
  const selectedHat = isHatUnlocked(validHat, bankStars) ? validHat : 'navy-school';

  const validPet = PET_CATALOG.some((p) => p.id === obj.selectedPet)
    ? (obj.selectedPet as PetTypeId)
    : 'none';
  const selectedPet = isPetUnlocked(validPet, bankStars) ? validPet : 'none';

  const leaderboard: LeaderboardEntry[] = [];
  if (Array.isArray(obj.leaderboard)) {
    for (const entry of obj.leaderboard) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      if (typeof e.name !== 'string' || typeof e.score !== 'number') continue;
      const rank: RankGrade =
        e.rank === 'S' || e.rank === 'A' || e.rank === 'B' || e.rank === 'C'
          ? e.rank
          : computeRank(e.score);
      leaderboard.push({
        name: e.name.trim().slice(0, 16) || 'Walker',
        score: Math.max(0, Math.round(e.score)),
        rank,
        timeSec: typeof e.timeSec === 'number' && Number.isFinite(e.timeSec) ? Math.max(0, Math.round(e.timeSec)) : 0,
        stars: typeof e.stars === 'number' && Number.isFinite(e.stars) ? Math.max(0, Math.round(e.stars)) : 0,
        date: typeof e.date === 'string' ? e.date : ''
      });
    }
  }
  leaderboard.sort((a, b) => b.score - a.score);

  return {
    playerName,
    bankStars,
    selectedHat,
    selectedPet,
    leaderboard: leaderboard.slice(0, 5)
  };
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { ...memoryFallback, leaderboard: [...memoryFallback.leaderboard] };
    const parsed = sanitizeSave(JSON.parse(raw));
    memoryFallback = parsed;
    return parsed;
  } catch {
    return { ...memoryFallback, leaderboard: [...memoryFallback.leaderboard] };
  }
}

export function persistSave(save: SaveData): void {
  const clean = sanitizeSave(save);
  memoryFallback = clean;
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Graceful fallback in private browsing / restricted storage
  }
}

export function updatePlayerName(name: string): SaveData {
  const save = loadSave();
  const trimmed = name.trim().slice(0, 16);
  save.playerName = trimmed.length > 0 ? trimmed : 'Henry';
  persistSave(save);
  return save;
}

export function selectHatStyle(hatId: HatStyleId): SaveData {
  const save = loadSave();
  if (isHatUnlocked(hatId, save.bankStars)) {
    save.selectedHat = hatId;
    persistSave(save);
  }
  return save;
}

export function selectPetType(petId: PetTypeId): SaveData {
  const save = loadSave();
  if (isPetUnlocked(petId, save.bankStars)) {
    save.selectedPet = petId;
    persistSave(save);
  }
  return save;
}

export function recordRunResult(params: {
  name: string;
  score: number;
  timeSec: number;
  runStars: number;
}): RunResultSummary {
  const save = loadSave();
  const prevStars = save.bankStars;
  const rank = computeRank(params.score);
  const rankStarBonus = getRankStarBonus(rank);
  const earnedStars = Math.max(0, Math.round(params.runStars)) + rankStarBonus;
  const nextStars = prevStars + earnedStars;

  const newlyUnlockedHats = HAT_CATALOG.filter(
    (h) => h.cost > prevStars && h.cost <= nextStars
  );
  const newlyUnlockedPets = PET_CATALOG.filter(
    (p) => p.cost > prevStars && p.cost <= nextStars
  );

  save.playerName = params.name.trim().slice(0, 16) || save.playerName || 'Henry';
  save.bankStars = nextStars;

  const today = new Date();
  const dateStr = `${today.getDate()}/${today.getMonth() + 1}`;
  const entry: LeaderboardEntry = {
    name: save.playerName,
    score: Math.max(0, Math.round(params.score)),
    rank,
    timeSec: Math.max(0, Math.round(params.timeSec)),
    stars: Math.max(0, Math.round(params.runStars)),
    date: dateStr
  };

  const combined = [...save.leaderboard, entry].sort((a, b) => b.score - a.score);
  const top5 = combined.slice(0, 5);
  const leaderboardIndex = top5.indexOf(entry);
  save.leaderboard = top5;

  persistSave(save);

  return {
    save,
    rank,
    rankStarBonus,
    newlyUnlockedHats,
    newlyUnlockedPets,
    leaderboardIndex
  };
}
