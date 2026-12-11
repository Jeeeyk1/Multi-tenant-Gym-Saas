import { api, SLOW_REQUEST_TIMEOUT_MS } from './api';
import type { WorkoutSuggestion, WorkoutPlanRequest, WorkoutExercise, MealSuggestion, MealPlanRequest, MealAnalysis, FoodLog, ExerciseInstructions, ExerciseMedia, AiUsage } from '../types';

/** The numbers a logged meal can carry: whole calories, macros with at most one decimal. */
interface FoodLogFields {
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
}

/** AI generation waits on the provider, so it gets longer than the default timeout. */
const SLOW_AI = { timeoutMs: SLOW_REQUEST_TIMEOUT_MS };

export const aiService = {
  getLatestWorkoutPlan: (gymId: string, memberId: string) =>
    api.get<{ suggestion: string; generatedAt: string } | null>(
      `/gyms/${gymId}/members/${memberId}/ai/workout-plan`,
    ),

  getWorkoutSuggestion: (gymId: string, memberId: string, params: WorkoutPlanRequest = {}, idempotencyKey?: string) =>
    api.post<WorkoutSuggestion>(`/gyms/${gymId}/members/${memberId}/ai/workout-suggestion`, params, { ...SLOW_AI, idempotencyKey }),

  swapWorkoutExercise: (
    gymId: string,
    memberId: string,
    body: { day: string; sectionTitle: string; exerciseName: string; reason?: string },
    idempotencyKey?: string,
  ) =>
    api.post<{ exercise: WorkoutExercise }>(
      `/gyms/${gymId}/members/${memberId}/ai/workout-exercise-swap`,
      body,
      { ...SLOW_AI, idempotencyKey },
    ),

  getLatestMealPlan: (gymId: string, memberId: string) =>
    api.get<{ suggestion: string; generatedAt: string } | null>(
      `/gyms/${gymId}/members/${memberId}/ai/meal-plan`,
    ),

  getMealSuggestion: (gymId: string, memberId: string, params: MealPlanRequest, idempotencyKey?: string) =>
    api.post<MealSuggestion>(`/gyms/${gymId}/members/${memberId}/ai/meal-suggestion`, params, { ...SLOW_AI, idempotencyKey }),

  analyseMeal: (
    gymId: string,
    memberId: string,
    options: { description?: string; photoUrl?: string },
    idempotencyKey?: string,
  ) => api.post<MealAnalysis>(`/gyms/${gymId}/members/${memberId}/ai/analyse-meal`, options, { ...SLOW_AI, idempotencyKey }),

  uploadFoodPhoto: async (gymId: string, memberId: string, photoUri: string): Promise<{ url: string }> => {
    const formData = new FormData();
    const filename = photoUri.split('/').pop() ?? 'photo.jpg';
    const ext = filename.split('.').pop()?.toLowerCase() ?? 'jpg';
    const mimeType = ext === 'png' ? 'image/png' : 'image/jpeg';
    formData.append('photo', { uri: photoUri, name: filename, type: mimeType } as unknown as Blob);
    return api.upload<{ url: string }>(`/gyms/${gymId}/members/${memberId}/ai/food-photo`, formData);
  },

  /**
   * `date` (YYYY-MM-DD, gym timezone) adds the meal to an earlier day, up to 30 days back; omit for now. `photoUrl`
   * is only for a photo-logged meal: the URL uploadFoodPhoto returned.
   */
  logFood: (
    gymId: string,
    memberId: string,
    data: FoodLogFields & { description: string; date?: string; photoUrl?: string },
    idempotencyKey?: string,
  ) => api.post<FoodLog>(`/gyms/${gymId}/members/${memberId}/food-logs`, data, { idempotencyKey }),

  /** Only what's sent changes. Meals from today and the 30 days before only. */
  updateFoodLog: (gymId: string, memberId: string, logId: string, data: FoodLogFields & { description?: string }) =>
    api.patch<FoodLog>(`/gyms/${gymId}/members/${memberId}/food-logs/${logId}`, data),

  deleteFoodLog: (gymId: string, memberId: string, logId: string) =>
    api.delete<void>(`/gyms/${gymId}/members/${memberId}/food-logs/${logId}`),

  /** `date` (YYYY-MM-DD, gym timezone) limits the list to that day. */
  listFoodLogs: (gymId: string, memberId: string, limit = 20, date?: string) =>
    api.get<FoodLog[]>(
      `/gyms/${gymId}/members/${memberId}/food-logs?limit=${limit}${date ? `&date=${date}` : ''}`,
    ),

  /** How much of each AI feature the member has left this month. */
  getUsage: (gymId: string, memberId: string) =>
    api.get<AiUsage>(`/gyms/${gymId}/members/${memberId}/ai/usage`),

  getExerciseInstructions: (gymId: string, memberId: string, exerciseName: string) =>
    api.post<ExerciseInstructions>(
      `/gyms/${gymId}/members/${memberId}/ai/exercise-instructions`,
      { exerciseName },
      SLOW_AI,
    ),

  getExerciseMedia: (gymId: string, memberId: string, exerciseName: string) =>
    api.get<ExerciseMedia>(
      `/gyms/${gymId}/members/${memberId}/ai/exercise-media?name=${encodeURIComponent(exerciseName)}`,
    ),
};
