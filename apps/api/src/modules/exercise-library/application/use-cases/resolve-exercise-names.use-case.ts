import { Injectable } from '@nestjs/common';
import { ExerciseLibraryRepository } from '../../infrastructure/persistence/exercise-library.repository';
import { ExerciseMediaUrls } from '../exercise-media-urls';
import { toLibraryExerciseView, type LibraryExerciseView } from '../library-exercise.view';

/**
 * Finds the library exercise for each name, e.g. the exercises of an AI plan day, so the day can be started as a
 * logged workout. Names match case-insensitively; a name with no match (an older AI plan) gets null.
 */
@Injectable()
export class ResolveExerciseNamesUseCase {
  constructor(
    private readonly repo: ExerciseLibraryRepository,
    private readonly media: ExerciseMediaUrls,
  ) {}

  async execute(names: string[]): Promise<{ name: string; exercise: LibraryExerciseView | null }[]> {
    const normalize = (name: string) => name.toLowerCase().trim();
    const rows = await this.repo.findByNormalizedNames([...new Set(names.map(normalize))]);
    const byName = new Map(rows.map((row) => [row.normalizedName, row]));
    return names.map((name) => {
      const row = byName.get(normalize(name));
      return { name, exercise: row ? toLibraryExerciseView(row, this.media) : null };
    });
  }
}
