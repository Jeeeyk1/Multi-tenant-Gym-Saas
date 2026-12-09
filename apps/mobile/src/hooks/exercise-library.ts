import { keepPreviousData, useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { exerciseLibraryService } from '../services/exercise-library.service';
import type { LibraryMuscle } from '../constants/enums';
import type { LibraryExercisePage, ResolvedExerciseName } from '../types';

export interface ExerciseLibraryFilters {
  search: string;
  primaryMuscle: LibraryMuscle | null;
}

// The library is shared by every gym, so its keys carry no gymId.
export const exerciseLibraryKeys = {
  all: ['exercise-library'] as const,
  search: (filters: ExerciseLibraryFilters) => [...exerciseLibraryKeys.all, 'search', filters] as const,
};

const PAGE_SIZE = 30;
/** The library only changes when it is re-seeded. */
const LIBRARY_STALE_TIME = 10 * 60_000;

export function useExerciseLibrarySearch(filters: ExerciseLibraryFilters) {
  return useInfiniteQuery<LibraryExercisePage>({
    queryKey: exerciseLibraryKeys.search(filters),
    queryFn: ({ pageParam }) =>
      exerciseLibraryService.search({
        search: filters.search || undefined,
        primaryMuscle: filters.primaryMuscle ?? undefined,
        page: pageParam as number,
        limit: PAGE_SIZE,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page * lastPage.meta.limit < lastPage.meta.total ? lastPage.meta.page + 1 : undefined,
    // Keep showing the last results while a new search or filter loads, instead of flashing empty.
    placeholderData: keepPreviousData,
    staleTime: LIBRARY_STALE_TIME,
  });
}

/** Matches names to library exercises. A POST, but it changes nothing, so no cache is invalidated. */
export function useResolveExerciseNames() {
  return useMutation<ResolvedExerciseName[], Error, string[]>({
    mutationFn: (names) => exerciseLibraryService.resolve(names),
  });
}
