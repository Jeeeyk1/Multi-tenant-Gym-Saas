import { MuscleGroup } from '../../../common/enums';

/**
 * Maps an exercise library muscle (free-exercise-db primaryMuscles) to the muscle group whose clip the
 * workout screen shows. "neck" has no clip.
 *
 * The dataset only says "shoulders", so this gives the whole-shoulder clip; common exercises carry a more
 * detailed group (see muscleGroupForExercise).
 */
const LIBRARY_MUSCLES: Record<string, MuscleGroup> = {
  abdominals: MuscleGroup.ABDOMINALS,
  abductors: MuscleGroup.ABDUCTORS,
  adductors: MuscleGroup.ADDUCTORS,
  biceps: MuscleGroup.BICEPS,
  calves: MuscleGroup.CALVES,
  chest: MuscleGroup.CHEST,
  forearms: MuscleGroup.FOREARMS,
  glutes: MuscleGroup.GLUTES,
  hamstrings: MuscleGroup.HAMSTRINGS,
  lats: MuscleGroup.LATS,
  'lower back': MuscleGroup.LOWER_BACK,
  'middle back': MuscleGroup.MIDDLE_BACK,
  quadriceps: MuscleGroup.QUADRICEPS,
  shoulders: MuscleGroup.SHOULDERS,
  traps: MuscleGroup.TRAPS,
  triceps: MuscleGroup.TRICEPS,
};

export function muscleGroupForMuscle(muscle: string | null | undefined): MuscleGroup | null {
  if (!muscle) return null;
  return LIBRARY_MUSCLES[muscle.toLowerCase().trim()] ?? null;
}

const MUSCLE_GROUPS = new Set<string>(Object.values(MuscleGroup));

export interface LibraryExerciseMuscles {
  isCommon: boolean;
  /** Detailed group set for common exercises (db/seeds/data/common-exercises.json); null means no clip. */
  muscleGroup: string | null;
  primaryMuscles: string[];
}

/**
 * The clip for a library exercise. Common exercises use their curated group, which is more detailed
 * (side_delts rather than shoulders) and null for exercises without a clip such as cardio machines.
 * Every other exercise maps its first primary muscle.
 */
export function muscleGroupForExercise(exercise: LibraryExerciseMuscles): MuscleGroup | null {
  if (exercise.isCommon) {
    return exercise.muscleGroup && MUSCLE_GROUPS.has(exercise.muscleGroup) ? (exercise.muscleGroup as MuscleGroup) : null;
  }
  return muscleGroupForMuscle(exercise.primaryMuscles[0]);
}
