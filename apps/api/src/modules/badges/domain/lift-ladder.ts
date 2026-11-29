import { BadgeRank } from '../../../common/enums';

export const LADDER_TIERS = [BadgeRank.BRONZE, BadgeRank.SILVER, BadgeRank.GOLD] as const;
export type LadderTier = (typeof LADDER_TIERS)[number];
export type LadderWeights = Record<LadderTier, number>;

// Suggested starting weights (kg, actual weight on an approved lift) for the global
// exercises. Gyms can change them per lift.
const BY_EXERCISE: Record<string, [number, number, number]> = {
  'Back squat': [60, 80, 100],
  'Front squat': [50, 70, 90],
  'Bench press': [40, 60, 80],
  'Incline bench press': [35, 50, 70],
  'Dumbbell bench press': [30, 40, 50],
  'Conventional deadlift': [80, 110, 140],
  'Sumo deadlift': [80, 110, 140],
  'Romanian deadlift': [60, 80, 100],
  'Overhead press': [30, 40, 55],
  'Seated dumbbell press': [20, 30, 40],
  'Barbell row': [40, 60, 80],
  'Weighted pull-up': [10, 20, 30],
  'Lat pulldown': [40, 55, 70],
  'Leg press': [100, 150, 200],
  'Leg curl': [30, 45, 60],
  'Leg extension': [40, 60, 80],
  'Barbell curl': [20, 30, 40],
  'Tricep pushdown': [20, 30, 40],
};

// For gym-specific exercises without their own defaults.
const BY_CATEGORY: Record<string, [number, number, number]> = {
  LEGS: [60, 90, 120],
  CHEST: [40, 60, 80],
  BACK: [40, 60, 80],
  SHOULDERS: [25, 35, 50],
  ARMS: [15, 25, 35],
};
const FALLBACK: [number, number, number] = [20, 40, 60];

// Matched case-insensitively, so "Back squat" and "Back Squat" get the same defaults.
const BY_EXERCISE_LOWER = new Map(Object.entries(BY_EXERCISE).map(([name, w]) => [name.toLowerCase(), w]));

export function defaultLadder(exercise: { name: string; category: string }): LadderWeights {
  const [bronze, silver, gold] = BY_EXERCISE_LOWER.get(exercise.name.trim().toLowerCase()) ?? BY_CATEGORY[exercise.category] ?? FALLBACK;
  return { BRONZE: bronze, SILVER: silver, GOLD: gold };
}

export function isValidLadder(w: LadderWeights): boolean {
  return w.BRONZE > 0 && w.BRONZE < w.SILVER && w.SILVER < w.GOLD;
}

const TIER_LABEL: Record<LadderTier, string> = { BRONZE: 'Bronze', SILVER: 'Silver', GOLD: 'Gold' };

export function ladderBadgeName(exerciseName: string, tier: LadderTier): string {
  return `${exerciseName} · ${TIER_LABEL[tier]}`;
}

export function ladderBadgeDescription(exerciseName: string, weightKg: number): string {
  return `Lift ${weightKg} kg or more on ${exerciseName} in a lift approved by your gym.`;
}
