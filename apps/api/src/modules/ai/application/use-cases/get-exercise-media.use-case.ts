import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MuscleGroup } from '../../../../common/enums';
import { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { muscleGroupForMuscle } from '../../domain/exercise-muscle-groups';

export interface ExerciseMedia {
  muscleGroup: MuscleGroup | null;
  /** Looping muscle-map clip; null when the exercise has no muscle group or clips aren't configured. */
  muscleClipUrl: string | null;
}

@Injectable()
export class GetExerciseMediaUseCase {
  private readonly clipsBaseUrl: string | null;

  constructor(
    private readonly aiRepository: AiRepository,
    config: ConfigService,
  ) {
    this.clipsBaseUrl = config.get<string>('MUSCLE_CLIPS_BASE_URL')?.replace(/\/+$/, '') || null;
  }

  async execute(exerciseName: string): Promise<ExerciseMedia> {
    const normalized = exerciseName.toLowerCase().trim();
    const exercise = await this.aiRepository.findLibraryExercise(normalized);
    const muscleGroup = muscleGroupForMuscle(exercise?.primaryMuscles[0]);
    return {
      muscleGroup,
      muscleClipUrl: muscleGroup && this.clipsBaseUrl ? `${this.clipsBaseUrl}/${muscleGroup}.mp4` : null,
    };
  }
}
