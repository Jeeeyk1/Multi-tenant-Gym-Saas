import { MuscleGroup } from '../../../common/enums';

/**
 * Maps the exercise dataset's target muscle (exercise_media.primary_muscles) to the muscle group
 * whose clip the workout screen shows. Targets with no clip (e.g. "cardiovascular system") are absent.
 *
 * The current dataset only says "delts", so shoulder exercises get the whole-shoulder clip until the
 * detailed exercise mapping adds front/side/rear delts.
 */
const DATASET_TARGETS: Record<string, MuscleGroup> = {
  abs: MuscleGroup.ABDOMINALS,
  pectorals: MuscleGroup.CHEST,
  biceps: MuscleGroup.BICEPS,
  glutes: MuscleGroup.GLUTES,
  delts: MuscleGroup.SHOULDERS,
  triceps: MuscleGroup.TRICEPS,
  'upper back': MuscleGroup.MIDDLE_BACK,
  lats: MuscleGroup.LATS,
  calves: MuscleGroup.CALVES,
  quads: MuscleGroup.QUADRICEPS,
  forearms: MuscleGroup.FOREARMS,
  hamstrings: MuscleGroup.HAMSTRINGS,
  spine: MuscleGroup.LOWER_BACK,
  traps: MuscleGroup.TRAPS,
  'levator scapulae': MuscleGroup.TRAPS,
  adductors: MuscleGroup.ADDUCTORS,
  abductors: MuscleGroup.ABDUCTORS,
};

export function muscleGroupForTarget(target: string | null | undefined): MuscleGroup | null {
  if (!target) return null;
  return DATASET_TARGETS[target.toLowerCase().trim()] ?? null;
}
