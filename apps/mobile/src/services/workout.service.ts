import { api } from './api';
import type { DeloadWeekChoice } from '../constants/enums';
import type {
  DeloadWeeks,
  LastSets,
  LogWorkoutSessionInput,
  LoggedWorkoutSession,
  SaveWorkoutRoutineInput,
  WorkoutCalendar,
  WorkoutRoutine,
  WorkoutSessionDetail,
  WorkoutSessionsPage,
  WorkoutSummary,
} from '../types';

export const workoutService = {
  logSession: (gymId: string, data: LogWorkoutSessionInput) =>
    api.post<LoggedWorkoutSession>(`/gyms/${gymId}/workout-sessions`, data),

  /** The member's sets the last time they did each exercise. */
  getLastSets: (gymId: string, exerciseIds: string[]) =>
    api.get<LastSets[]>(
      `/gyms/${gymId}/workout-sessions/last-sets?exerciseIds=${exerciseIds.map(encodeURIComponent).join(',')}`,
    ),

  listSessions: (gymId: string, page = 1, limit = 20) =>
    api.get<WorkoutSessionsPage>(`/gyms/${gymId}/workout-sessions?page=${page}&limit=${limit}`),

  getSession: (gymId: string, sessionId: string) =>
    api.get<WorkoutSessionDetail>(`/gyms/${gymId}/workout-sessions/${sessionId}`),

  getDeloadWeeks: (gymId: string) => api.get<DeloadWeeks>(`/gyms/${gymId}/deload-weeks`),

  /** One deload week in any 4; this week or last week. */
  markDeloadWeek: (gymId: string, week: DeloadWeekChoice) =>
    api.post<DeloadWeeks>(`/gyms/${gymId}/deload-weeks`, { week }),

  /** Only this week can be unmarked. */
  unmarkCurrentDeloadWeek: (gymId: string) => api.delete<DeloadWeeks>(`/gyms/${gymId}/deload-weeks/current`),

  /** The member's training days in a month (YYYY-MM, gym timezone). */
  getCalendar: (gymId: string, month: string) =>
    api.get<WorkoutCalendar>(`/gyms/${gymId}/workout-sessions/calendar?month=${month}`),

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
