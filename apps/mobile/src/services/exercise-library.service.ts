import { api } from './api';
import type { LibraryMuscle } from '../constants/enums';
import type { LibraryExercisePage, ResolvedExerciseName } from '../types';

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

  /** Matches names (e.g. an AI plan day's exercises) to library exercises, in the same order. */
  resolve: (names: string[]) => api.post<ResolvedExerciseName[]>('/exercise-library/resolve', { names }),
};
