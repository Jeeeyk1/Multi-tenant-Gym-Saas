import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { workoutService } from '../services/workout.service';
import { RoutineErrorCode } from '../constants/enums';
import type { ApiErrorFields } from '../services/api';
import type {
  SaveWorkoutRoutineInput,
  WorkoutRoutine,
  WorkoutSession,
  WorkoutSessionsPage,
  WorkoutSummary,
} from '../types';

export const workoutKeys = {
  all: ['workouts'] as const,
  sessions: (gymId: string | undefined, limit: number) =>
    [...workoutKeys.all, 'sessions', { gymId, limit }] as const,
  summary: (gymId: string | undefined) => [...workoutKeys.all, 'summary', gymId] as const,
  routines: (gymId: string | undefined) => [...workoutKeys.all, 'routines', gymId] as const,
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
  return useMutation<
    WorkoutSession,
    Error,
    {
      workoutType: string;
      startedAt: string;
      endedAt: string;
      durationMinutes: number;
      caloriesBurned?: number;
      avgHeartRate?: number;
      notes?: string;
    }
  >({
    mutationFn: (data) => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.logSession(gymId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workoutKeys.all });
    },
  });
}

export type RoutineMutationError = Error & ApiErrorFields;

/** The member's saved workouts, most recently updated first. */
export function useWorkoutRoutines() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<WorkoutRoutine[]>({
    queryKey: workoutKeys.routines(gymId),
    queryFn: () => workoutService.listRoutines(gymId!),
    enabled: Boolean(gymId),
  });
}

/** One saved workout, read from the list (there is no single-routine endpoint; a member has at most 50). */
export function useWorkoutRoutine(routineId: string) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<WorkoutRoutine[], Error, WorkoutRoutine | null>({
    queryKey: workoutKeys.routines(gymId),
    queryFn: () => workoutService.listRoutines(gymId!),
    enabled: Boolean(gymId),
    select: (routines) => routines.find((r) => r.id === routineId) ?? null,
  });
}

/** Puts a saved routine at the front of the cached list, matching the API's most-recently-updated order. */
function putFirst(routines: WorkoutRoutine[] | undefined, saved: WorkoutRoutine): WorkoutRoutine[] {
  return [saved, ...(routines ?? []).filter((r) => r.id !== saved.id)];
}

function useRoutineErrorRecovery(gymId: string | undefined) {
  const queryClient = useQueryClient();
  return (err: RoutineMutationError, routineId?: string) => {
    if (err.code === RoutineErrorCode.ROUTINE_NOT_FOUND && routineId) {
      queryClient.setQueryData<WorkoutRoutine[]>(workoutKeys.routines(gymId), (old) =>
        old?.filter((r) => r.id !== routineId),
      );
    }
    // An exercise left the library: refetch so the builder shows it as unavailable.
    if (err.code === RoutineErrorCode.UNKNOWN_EXERCISE) {
      queryClient.invalidateQueries({ queryKey: workoutKeys.routines(gymId) });
    }
  };
}

export function useCreateRoutine() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  const recover = useRoutineErrorRecovery(gymId);
  return useMutation<WorkoutRoutine, RoutineMutationError, SaveWorkoutRoutineInput>({
    mutationFn: (data) => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.createRoutine(gymId, data);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<WorkoutRoutine[]>(workoutKeys.routines(gymId), (old) => putFirst(old, saved));
    },
    onError: (err) => recover(err),
  });
}

export function useUpdateRoutine(routineId: string) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  const recover = useRoutineErrorRecovery(gymId);
  return useMutation<WorkoutRoutine, RoutineMutationError, SaveWorkoutRoutineInput>({
    mutationFn: (data) => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.updateRoutine(gymId, routineId, data);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<WorkoutRoutine[]>(workoutKeys.routines(gymId), (old) => putFirst(old, saved));
    },
    onError: (err) => recover(err, routineId),
  });
}

export function useDeleteRoutine(routineId: string) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  const recover = useRoutineErrorRecovery(gymId);
  return useMutation<void, RoutineMutationError, void>({
    mutationFn: () => {
      if (!gymId) throw new Error('Not authenticated');
      return workoutService.deleteRoutine(gymId, routineId);
    },
    onSuccess: () => {
      queryClient.setQueryData<WorkoutRoutine[]>(workoutKeys.routines(gymId), (old) =>
        old?.filter((r) => r.id !== routineId),
      );
    },
    onError: (err) => recover(err, routineId),
  });
}
