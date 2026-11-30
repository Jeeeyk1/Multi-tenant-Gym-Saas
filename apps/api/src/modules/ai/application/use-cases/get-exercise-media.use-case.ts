import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MuscleGroup } from '../../../../common/enums';
import { AiRepository } from '../../infrastructure/persistence/ai.repository';
import { muscleGroupForTarget } from '../../domain/exercise-muscle-groups';

export interface ExerciseMedia {
  gifUrl: string | null;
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
    const cached = await this.aiRepository.getExerciseMedia(normalized);
    const muscleGroup = muscleGroupForTarget(cached?.primaryMuscles);
    return {
      gifUrl: cached?.gifUrl ?? null,
      muscleGroup,
      muscleClipUrl: muscleGroup && this.clipsBaseUrl ? `${this.clipsBaseUrl}/${muscleGroup}.mp4` : null,
    };
  }
}
