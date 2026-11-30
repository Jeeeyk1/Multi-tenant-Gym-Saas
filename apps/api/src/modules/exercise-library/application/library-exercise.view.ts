import type { MuscleGroup } from '../../../common/enums';
import { muscleGroupForExercise } from '../domain/exercise-muscle-groups';
import type { LibraryExerciseRow } from '../infrastructure/persistence/exercise-library.repository';
import type { ExerciseMediaUrls } from './exercise-media-urls';

/** A library exercise as the apps see it: what to show in a picker and on the workout screen. */
export interface LibraryExerciseView {
  id: string;
  name: string;
  category: string;
  level: string;
  equipment: string | null;
  primaryMuscles: string[];
  isCommon: boolean;
  muscleGroup: MuscleGroup | null;
  muscleClipUrl: string | null;
  imageUrls: string[];
}

export function toLibraryExerciseView(row: LibraryExerciseRow, media: ExerciseMediaUrls): LibraryExerciseView {
  const muscleGroup = muscleGroupForExercise(row);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    level: row.level,
    equipment: row.equipment,
    primaryMuscles: row.primaryMuscles,
    isCommon: row.isCommon,
    muscleGroup,
    muscleClipUrl: media.clipUrl(muscleGroup),
    imageUrls: media.imageUrls(row.imagePaths),
  };
}
