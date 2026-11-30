import { api } from './api';
import type { LibraryMuscle } from '../constants/enums';
import type { LibraryExercisePage } from '../types';

export interface ExerciseLibraryQuery {
  search?: string;
  primaryMuscle?: LibraryMuscle;
  page: number;
  limit: number;
}

export const exerciseLibraryService = {
  /** Common exercises first, then by name. */
  search: ({ search, primaryMuscle, page, limit }: ExerciseLibraryQuery) => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (primaryMuscle) params.set('primaryMuscle', primaryMuscle);
    return api.get<LibraryExercisePage>(`/exercise-library?${params.toString()}`);
  },
};
