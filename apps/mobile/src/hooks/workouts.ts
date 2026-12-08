import { useCallback, useRef } from 'react';
import {
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { workoutService } from '../services/workout.service';
import { RoutineErrorCode, SessionErrorCode } from '../constants/enums';
import { useRefreshEarnedBadges } from './badges';
import { isUuid } from '../lib/client-id';
import type { ApiErrorFields } from '../services/api';
import type {
  DeloadWeeks,
  LastSets,
  LogWorkoutSessionInput,
  LoggedWorkoutSession,
  SaveWorkoutRoutineInput,
  WorkoutRoutine,
  WorkoutSessionDetail,
  WorkoutSessionsPage,
  WorkoutSummary,
} from '../types';

export const workoutKeys = {
  all: ['workouts'] as const,
  allSessions: () => [...workoutKeys.all, 'sessions'] as const,
  sessions: (gymId: string | undefined, limit: number) =>
    [...workoutKeys.allSessions(), { gymId, limit }] as const,
  // Not under allSessions: a logged session never changes, so logging another doesn't need to refetch it.
  session: (gymId: string | undefined, sessionId: string) =>
    [...workoutKeys.all, 'session', { gymId, sessionId }] as const,
  summary: (gymId: string | undefined) => [...workoutKeys.all, 'summary', gymId] as const,
  routines: (gymId: string | undefined) => [...workoutKeys.all, 'routines', gymId] as const,
  allCalendars: () => [...workoutKeys.all, 'calendar'] as const,
  deloadWeeks: (gymId: string | undefined) => [...workoutKeys.all, 'deload-weeks', gymId] as const,
  calendar: (gymId: string | undefined, month: string) => [...workoutKeys.allCalendars(), { gymId, month }] as const,
  allLastSets: () => [...workoutKeys.all, 'last-sets'] as const,
  lastSets: (gymId: string | undefined, exerciseIds: string[]) =>
    [...workoutKeys.allLastSets(), { gymId, exerciseIds }] as const,
};

const PAGE_SIZE = 20;

export function useWorkoutSessions(limit = PAGE_SIZE) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useInfiniteQuery<WorkoutSessionsPage>({
    queryKey: workoutKeys.sessions(gymId, limit),
    queryFn: ({ pageParam = 1 }) =>
      workoutService.listSessions(gymId!, pageParam as number, limit),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages
        ? lastPage.meta.page + 1
        : undefined,
    enabled: Boolean(gymId),
  });
}

/**
 * One session with its sets, or null when it isn't the member's (SESSION_NOT_FOUND). Sessions don't change once
 * saved, so it is never refetched on its own; pull to refresh still can. Skipped for an id that isn't a UUID.
 */
export function useWorkoutSession(sessionId: string | undefined) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const id = isUuid(sessionId) ? sessionId : '';
  return useQuery<WorkoutSessionDetail | null>({
    queryKey: workoutKeys.session(gymId, id),
    queryFn: async () => {
      try {
        return await workoutService.getSession(gymId!, id);
      } catch (err) {
        if ((err as ApiErrorFields).code === SessionErrorCode.SESSION_NOT_FOUND) return null;
        throw err;
      }
    },
    enabled: Boolean(gymId && id),
    staleTime: Infinity,
  });
}

/** All-time totals, computed by the API (the session list is paged, so it can't be summed here). */
export function useWorkoutSummary() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<WorkoutSummary>({
    queryKey: workoutKeys.summary(gymId),
    queryFn: () => workoutService.getSummary(gymId!),
    enabled: Boolean(gymId),
  });
}

export function useLogWorkoutSession() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  const refreshBadges = useRefreshEarnedBadges();
  return useMutation<LoggedWorkoutSession, Error & ApiErrorFields, LogWorkoutSessionInput>({
    mutationFn: (data) => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.logSession(gymId, data);
    },
    onSuccess: () => {
      // Saved workouts don't change when a session is logged, so only session-derived queries refetch.
      queryClient.invalidateQueries({ queryKey: workoutKeys.allSessions() });
      queryClient.invalidateQueries({ queryKey: workoutKeys.summary(gymId) });
      queryClient.invalidateQueries({ queryKey: workoutKeys.allLastSets() });
      // Every cached month: a session can be saved late, after its month has passed.
      queryClient.invalidateQueries({ queryKey: workoutKeys.allCalendars() });
      refreshBadges();
    },
  });
}

export function useDeloadWeeks() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery({
    queryKey: workoutKeys.deloadWeeks(gymId),
    queryFn: () => workoutService.getDeloadWeeks(gymId!),
    enabled: Boolean(gymId),
  });
}

/**
 * After marking or unmarking: the new state, the calendar's bands, and the badges that depend on the overload
 * streak (the collection and the member's own; the API awards before it responds).
 */
function useDeloadWeeksUpdated(gymId: string | undefined) {
  const queryClient = useQueryClient();
  const refreshBadges = useRefreshEarnedBadges();
  return {
    saved: (view: DeloadWeeks) => {
      queryClient.setQueryData(workoutKeys.deloadWeeks(gymId), view);
      queryClient.invalidateQueries({ queryKey: workoutKeys.allCalendars() });
      refreshBadges();
    },
    // A failure usually means the screen was stale (another device, the week rolled over): show the real state.
    failed: () => queryClient.invalidateQueries({ queryKey: workoutKeys.deloadWeeks(gymId) }),
  };
}

/** Marks a week (its Monday: the view's currentWeek or previousWeek) as a deload week. */
export function useMarkDeloadWeek() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const { saved, failed } = useDeloadWeeksUpdated(gymId);
  return useMutation<DeloadWeeks, Error & ApiErrorFields, string>({
    mutationFn: (weekStart) => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.markDeloadWeek(gymId, weekStart);
    },
    onSuccess: saved,
    onError: failed,
  });
}

/**
 * Unmarks this week. Safe to call twice (the card's Undo and the toast's): it does nothing while a request is
 * running, or when the cached state no longer has the week.
 */
export function useUnmarkDeloadWeek() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  const { saved, failed } = useDeloadWeeksUpdated(gymId);
  const inFlight = useRef(false);
  return useMutation<DeloadWeeks | null, Error & ApiErrorFields, string>({
    mutationFn: async (weekStart) => {
      if (!gymId) throw new Error('Not authenticated');
      const cached = queryClient.getQueryData<DeloadWeeks>(workoutKeys.deloadWeeks(gymId));
      if (inFlight.current || (cached && !cached.weeks.includes(weekStart))) return null;
      inFlight.current = true;
      try {
        return await workoutService.unmarkDeloadWeek(gymId, weekStart);
      } finally {
        inFlight.current = false;
      }
    },
    onSuccess: (view) => {
      if (view) saved(view);
    },
    onError: failed,
  });
}

/** One month (YYYY-MM, gym timezone) of training days, for the progress calendar. */
export function useWorkoutCalendar(month: string, enabled = true) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery({
    queryKey: workoutKeys.calendar(gymId, month),
    queryFn: () => workoutService.getCalendar(gymId!, month),
    enabled: enabled && Boolean(gymId),
  });
}

function lastSetsQueryOptions(gymId: string | undefined, exerciseIds: string[]) {
  // Sorted and de-duplicated so reordering the workout doesn't refetch.
  const ids = [...new Set(exerciseIds)].sort();
  return queryOptions({
    queryKey: workoutKeys.lastSets(gymId, ids),
    queryFn: () => workoutService.getLastSets(gymId!, ids),
    enabled: Boolean(gymId) && ids.length > 0,
    staleTime: 5 * 60_000,
  });
}

/** Each exercise's sets from the last time the member did it, keyed by exercise id. */
export function useLastSets(exerciseIds: string[]) {
  const { user } = useAuth();
  return useQuery({
    ...lastSetsQueryOptions(user?.gymId, exerciseIds),
    // Adding an exercise refetches the whole set; keep showing what we had meanwhile.
    placeholderData: keepPreviousData,
    select: (rows: LastSets[]) => new Map(rows.map((r) => [r.exerciseId, r])),
  });
}

/** Loads last time's sets ahead of starting, into the same cache entry the workout screen then reads. */
export function useFetchLastSets() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useCallback(
    async (exerciseIds: string[]): Promise<Map<string, LastSets>> => {
      if (!gymId || exerciseIds.length === 0) return new Map();
      const rows = await queryClient.fetchQuery(lastSetsQueryOptions(gymId, exerciseIds));
      return new Map(rows.map((r) => [r.exerciseId, r]));
    },
    [gymId, queryClient],
  );
}

export type RoutineMutationError = Error & ApiErrorFields;

function routinesQueryOptions(gymId: string | undefined) {
  return queryOptions({
    queryKey: workoutKeys.routines(gymId),
    queryFn: () => workoutService.listRoutines(gymId!),
    enabled: Boolean(gymId),
  });
}

/** The member's saved workouts, most recently updated first. */
export function useWorkoutRoutines() {
  const { user } = useAuth();
  return useQuery(routinesQueryOptions(user?.gymId));
}

/** One saved workout, read from the list (there is no single-routine endpoint; a member has at most 50). */
export function useWorkoutRoutine(routineId: string) {
  const { user } = useAuth();
  return useQuery({
    ...routinesQueryOptions(user?.gymId),
    select: (routines: WorkoutRoutine[]) => routines.find((r) => r.id === routineId) ?? null,
  });
}

/** Puts a saved routine at the front of the cached list, matching the API's most-recently-updated order. */
function useCacheSavedRoutine(gymId: string | undefined) {
  const queryClient = useQueryClient();
  return (saved: WorkoutRoutine) => {
    queryClient.setQueryData<WorkoutRoutine[]>(workoutKeys.routines(gymId), (old) => [
      saved,
      ...(old ?? []).filter((r) => r.id !== saved.id),
    ]);
  };
}

function useRemoveCachedRoutine(gymId: string | undefined, routineId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.setQueryData<WorkoutRoutine[]>(workoutKeys.routines(gymId), (old) =>
      old?.filter((r) => r.id !== routineId),
    );
  };
}

export function useCreateRoutine() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const cacheSaved = useCacheSavedRoutine(gymId);
  return useMutation<WorkoutRoutine, RoutineMutationError, SaveWorkoutRoutineInput>({
    mutationFn: (data) => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.createRoutine(gymId, data);
    },
    onSuccess: cacheSaved,
  });
}

export function useUpdateRoutine(routineId: string) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const cacheSaved = useCacheSavedRoutine(gymId);
  const removeCached = useRemoveCachedRoutine(gymId, routineId);
  return useMutation<WorkoutRoutine, RoutineMutationError, SaveWorkoutRoutineInput>({
    mutationFn: (data) => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.updateRoutine(gymId, routineId, data);
    },
    onSuccess: cacheSaved,
    onError: (err) => {
      if (err.code === RoutineErrorCode.ROUTINE_NOT_FOUND) removeCached();
    },
  });
}

export function useDeleteRoutine(routineId: string) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const removeCached = useRemoveCachedRoutine(gymId, routineId);
  return useMutation<void, RoutineMutationError, void>({
    mutationFn: () => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.deleteRoutine(gymId, routineId);
    },
    onSuccess: removeCached,
    onError: (err) => {
      if (err.code === RoutineErrorCode.ROUTINE_NOT_FOUND) removeCached();
    },
  });
}
