import { Injectable } from '@nestjs/common';
import { ExerciseLibraryRepository } from '../infrastructure/persistence/exercise-library.repository';
import { ExerciseMediaUrls } from './exercise-media-urls';
import { toLibraryExerciseView, type LibraryExerciseView } from './library-exercise.view';

/** Library exercises by id, for other modules that store exercise ids (routines, logged sets). */
@Injectable()
export class LibraryExerciseLookup {
  constructor(
    private readonly repo: ExerciseLibraryRepository,
    private readonly media: ExerciseMediaUrls,
  ) {}

  async byIds(ids: string[]): Promise<Map<string, LibraryExerciseView>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.repo.findByIds(unique);
    return new Map(rows.map((row) => [row.id, toLibraryExerciseView(row, this.media)]));
  }
}
