import { MuscleGroup } from '../../../common/enums';

/**
 * Maps an exercise library muscle (free-exercise-db primaryMuscles) to the muscle group whose clip the
 * workout screen shows. "neck" has no clip.
 *
 * The dataset only says "shoulders", so shoulder exercises get the whole-shoulder clip until the detailed
 * exercise mapping adds front/side/rear delts.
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
