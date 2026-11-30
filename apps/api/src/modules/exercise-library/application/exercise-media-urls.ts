import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MuscleGroup } from '../../../common/enums';

/**
 * Public URLs of an exercise's muscle-map clip and photos, built from MUSCLE_CLIPS_BASE_URL and
 * EXERCISE_IMAGES_BASE_URL (design/muscle-clips, design/exercise-images). Unset → no URLs.
 */
@Injectable()
export class ExerciseMediaUrls {
  private readonly clipsBaseUrl: string | null;
  private readonly imagesBaseUrl: string | null;

  constructor(config: ConfigService) {
    this.clipsBaseUrl = config.get<string>('MUSCLE_CLIPS_BASE_URL')?.replace(/\/+$/, '') || null;
    this.imagesBaseUrl = config.get<string>('EXERCISE_IMAGES_BASE_URL')?.replace(/\/+$/, '') || null;
  }

  clipUrl(muscleGroup: MuscleGroup | null): string | null {
    return muscleGroup && this.clipsBaseUrl ? `${this.clipsBaseUrl}/${muscleGroup}.mp4` : null;
  }

  imageUrls(imagePaths: string[]): string[] {
    return this.imagesBaseUrl ? imagePaths.map((p) => `${this.imagesBaseUrl}/${p}`) : [];
  }
}
