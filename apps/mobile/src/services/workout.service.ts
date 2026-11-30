import { api } from './api';
import type {
  LastSets,
  LogWorkoutSessionInput,
  SaveWorkoutRoutineInput,
  WorkoutRoutine,
  WorkoutSession,
  WorkoutSessionsPage,
  WorkoutSummary,
} from '../types';

export const workoutService = {
  logSession: (gymId: string, data: LogWorkoutSessionInput) =>
    api.post<WorkoutSession>(`/gyms/${gymId}/workout-sessions`, data),

  /** The member's sets the last time they did each exercise. */
  getLastSets: (gymId: string, exerciseIds: string[]) =>
    api.get<LastSets[]>(
      `/gyms/${gymId}/workout-sessions/last-sets?exerciseIds=${exerciseIds.map(encodeURIComponent).join(',')}`,
    ),

  listSessions: (gymId: string, page = 1, limit = 20) =>
    api.get<WorkoutSessionsPage>(`/gyms/${gymId}/workout-sessions?page=${page}&limit=${limit}`),

  getSummary: (gymId: string) => api.get<WorkoutSummary>(`/gyms/${gymId}/workout-sessions/summary`),

  /** Most recently updated first. */
  listRoutines: (gymId: string) => api.get<WorkoutRoutine[]>(`/gyms/${gymId}/workout-routines`),

  createRoutine: (gymId: string, data: SaveWorkoutRoutineInput) =>
    api.post<WorkoutRoutine>(`/gyms/${gymId}/workout-routines`, data),

  updateRoutine: (gymId: string, routineId: string, data: SaveWorkoutRoutineInput) =>
    api.put<WorkoutRoutine>(`/gyms/${gymId}/workout-routines/${routineId}`, data),

  deleteRoutine: (gymId: string, routineId: string) =>
    api.delete<void>(`/gyms/${gymId}/workout-routines/${routineId}`),
};
