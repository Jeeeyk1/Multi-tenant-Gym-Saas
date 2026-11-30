import { LibraryExerciseCategory, LibraryExerciseLevel } from '../../../common/enums';

/**
 * Names per group in the AI prompt, to keep it short. Common exercises are always included, even past the
 * cap; other exercises fill the remaining places.
 */
export const MAX_EXERCISES_PER_GROUP = 20;

/** Categories the AI may pick main-workout exercises from, grouped by primary muscle. */
const MAIN_CATEGORIES = new Set<string>([
  LibraryExerciseCategory.STRENGTH,
  LibraryExerciseCategory.POWERLIFTING,
  LibraryExerciseCategory.PLYOMETRICS,
]);

/** Warm-up and cool-down picks get their own groups instead of a muscle. */
const SECTION_GROUPS: Partial<Record<string, string>> = {
  [LibraryExerciseCategory.CARDIO]: 'warm-up cardio',
  [LibraryExerciseCategory.STRETCHING]: 'stretches',
};

/** Standard gym equipment first, so staples beat novelty variations (bands, balls, "other") within the cap. */
const EQUIPMENT_ORDER = ['barbell', 'dumbbell', 'cable', 'machine', 'body only', 'e-z curl bar', 'kettlebells'];

const LEVEL_ORDER: string[] = [
  LibraryExerciseLevel.BEGINNER,
  LibraryExerciseLevel.INTERMEDIATE,
  LibraryExerciseLevel.EXPERT,
];

export interface ExerciseOption {
  name: string;
  category: string;
  level: string;
  equipment: string | null;
  isCommon: boolean;
  primaryMuscles: string[];
}

function rank(order: string[], value: string | null): number {
  const i = value ? order.indexOf(value) : -1;
  return i === -1 ? order.length : i;
}

/**
 * Groups library exercises for the AI workout prompt: main-workout exercises by primary muscle, plus
 * "warm-up cardio" and "stretches". Within a group, common exercises come first, then by level (easier first),
 * equipment (standard gym equipment first) and name.
 * Olympic lifts and strongman events are left out: they need coaching the app can't give.
 */
export function groupExerciseOptions(exercises: ExerciseOption[]): Record<string, string[]> {
  const sorted = [...exercises].sort(
    (a, b) =>
      Number(b.isCommon) - Number(a.isCommon) ||
      rank(LEVEL_ORDER, a.level) - rank(LEVEL_ORDER, b.level) ||
      rank(EQUIPMENT_ORDER, a.equipment) - rank(EQUIPMENT_ORDER, b.equipment) ||
      a.name.localeCompare(b.name),
  );

  const groups: Record<string, string[]> = {};
  for (const ex of sorted) {
    const group = SECTION_GROUPS[ex.category] ?? (MAIN_CATEGORIES.has(ex.category) ? ex.primaryMuscles[0] : undefined);
    if (!group) continue;
    groups[group] ??= [];
    if (ex.isCommon || groups[group].length < MAX_EXERCISES_PER_GROUP) groups[group].push(ex.name);
  }
  return groups;
}
