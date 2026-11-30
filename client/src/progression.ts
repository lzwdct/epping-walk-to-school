export type RankGrade = 'S' | 'A' | 'B' | 'C';

export function computeRank(score: number): RankGrade {
  if (score >= 3200) return 'S';
  if (score >= 2200) return 'A';
  if (score >= 1300) return 'B';
  return 'C';
}
