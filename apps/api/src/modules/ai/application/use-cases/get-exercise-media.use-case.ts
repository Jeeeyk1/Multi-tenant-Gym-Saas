import { Injectable } from '@nestjs/common';
import { MuscleGroup } from '../../../../common/enums';
import { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { muscleGroupForExercise } from '../../../exercise-library/domain/exercise-muscle-groups';
import { ExerciseMediaUrls } from '../../../exercise-library/application/exercise-media-urls';

export interface ExerciseMedia {
  muscleGroup: MuscleGroup | null;
  /** Looping muscle-map clip; null when the exercise has no muscle group or clips aren't configured. */
  muscleClipUrl: string | null;
  /** Start and finish position photos; empty when the exercise has none or photos aren't configured. */
  imageUrls: string[];
}

@Injectable()
export class GetExerciseMediaUseCase {
  constructor(
    private readonly aiRepository: AiRepository,
    private readonly media: ExerciseMediaUrls,
  ) {}

  async execute(exerciseName: string): Promise<ExerciseMedia> {
    const normalized = exerciseName.toLowerCase().trim();
    const exercise = await this.aiRepository.findLibraryExercise(normalized);
    const muscleGroup = exercise ? muscleGroupForExercise(exercise) : null;
    return {
      muscleGroup,
      muscleClipUrl: this.media.clipUrl(muscleGroup),
      imageUrls: exercise ? this.media.imageUrls(exercise.imagePaths) : [],
    };
  }
}
