import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MuscleGroup } from '../../../../common/enums';
import { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { muscleGroupForExercise } from '../../domain/exercise-muscle-groups';

export interface ExerciseMedia {
  muscleGroup: MuscleGroup | null;
  /** Looping muscle-map clip; null when the exercise has no muscle group or clips aren't configured. */
  muscleClipUrl: string | null;
  /** Start and finish position photos; empty when the exercise has none or photos aren't configured. */
  imageUrls: string[];
}

@Injectable()
export class GetExerciseMediaUseCase {
  private readonly clipsBaseUrl: string | null;
  private readonly imagesBaseUrl: string | null;

  constructor(
    private readonly aiRepository: AiRepository,
    config: ConfigService,
  ) {
    this.clipsBaseUrl = config.get<string>('MUSCLE_CLIPS_BASE_URL')?.replace(/\/+$/, '') || null;
    this.imagesBaseUrl = config.get<string>('EXERCISE_IMAGES_BASE_URL')?.replace(/\/+$/, '') || null;
  }

  async execute(exerciseName: string): Promise<ExerciseMedia> {
    const normalized = exerciseName.toLowerCase().trim();
    const exercise = await this.aiRepository.findLibraryExercise(normalized);
    const muscleGroup = exercise ? muscleGroupForExercise(exercise) : null;
    return {
      muscleGroup,
      muscleClipUrl: muscleGroup && this.clipsBaseUrl ? `${this.clipsBaseUrl}/${muscleGroup}.mp4` : null,
      imageUrls: exercise && this.imagesBaseUrl ? exercise.imagePaths.map((p) => `${this.imagesBaseUrl}/${p}`) : [],
    };
  }
}
