import { Injectable } from '@nestjs/common';
import { ExerciseLibraryRepository } from '../../infrastructure/persistence/exercise-library.repository';
import { ExerciseMediaUrls } from '../exercise-media-urls';
import { toLibraryExerciseView } from '../library-exercise.view';

export interface SearchExerciseLibraryInput {
  search?: string;
  primaryMuscle?: string;
  category?: string;
  page: number;
  limit: number;
}

/** Library search for the exercise picker. Common exercises come first. */
@Injectable()
export class SearchExerciseLibraryUseCase {
  constructor(
    private readonly repo: ExerciseLibraryRepository,
    private readonly media: ExerciseMediaUrls,
  ) {}

  async execute(input: SearchExerciseLibraryInput) {
    const { items, total } = await this.repo.search({
      search: input.search?.trim() || undefined,
      primaryMuscle: input.primaryMuscle,
      category: input.category,
      skip: (input.page - 1) * input.limit,
      take: input.limit,
    });
    return {
      data: items.map((row) => toLibraryExerciseView(row, this.media)),
      meta: { total, page: input.page, limit: input.limit },
    };
  }
}
