import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { aiService } from '../services/ai.service';
import { useMyMember } from './members';
import { fitnessPlanKeys } from './fitness-plan';
import { useRefreshEarnedBadges } from './badges';
import { useIdempotencyKey } from '../lib/idempotency';
import type { FoodLog, MealAnalysis, MealPlan, MealStyle } from '../types';

export const nutritionKeys = {
  all: ['nutrition'] as const,
  foodLogs: (gymId: string | undefined, memberId: string | undefined, date: string | undefined) =>
    [...nutritionKeys.all, 'food-logs', gymId, memberId, date ?? 'today'] as const,
  aiUsage: (gymId: string | undefined, memberId: string | undefined) =>
    [...nutritionKeys.all, 'ai-usage', gymId, memberId] as const,
  recent: (gymId: string | undefined, memberId: string | undefined) =>
    [...nutritionKeys.all, 'food-logs', 'recent', gymId, memberId] as const,
};

function useIds() {
  const { user } = useAuth();
  const { data: member } = useMyMember();
  return { gymId: user?.gymId, memberId: member?.id };
}

/** One day's food log (YYYY-MM-DD, gym timezone). */
export function useFoodLogs(date: string | undefined) {
  const { gymId, memberId } = useIds();
  return useQuery({
    queryKey: nutritionKeys.foodLogs(gymId, memberId, date),
    queryFn: () => aiService.listFoodLogs(gymId!, memberId!, 100, date),
    enabled: Boolean(gymId && memberId && date),
  });
}

/** Distinct recent meals (newest first) for one-tap re-logging. No AI involved. */
export function useRecentFoods(max = 6) {
  const { gymId, memberId } = useIds();
  return useQuery({
    queryKey: nutritionKeys.recent(gymId, memberId),
    queryFn: () => aiService.listFoodLogs(gymId!, memberId!, 40),
    enabled: Boolean(gymId && memberId),
    select: (logs: FoodLog[]) => {
      const seen = new Set<string>();
      return logs
        .filter((l) => {
          const key = l.description.trim().toLowerCase();
          if (seen.has(key) || l.calories === null) return false;
          seen.add(key);
          return true;
        })
        .slice(0, max);
    },
  });
}

export function useAiUsage() {
  const { gymId, memberId } = useIds();
  return useQuery({
    queryKey: nutritionKeys.aiUsage(gymId, memberId),
    queryFn: () => aiService.getUsage(gymId!, memberId!),
    enabled: Boolean(gymId && memberId),
  });
}

function useRefreshAfterAi() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [...nutritionKeys.all, 'ai-usage'] });
}

/** AI estimate of a typed meal. Counts toward the monthly typed-meal limit. */
export function useAnalyseMeal() {
  const { gymId, memberId } = useIds();
  const refreshUsage = useRefreshAfterAi();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (description: string): Promise<MealAnalysis> =>
      aiService.analyseMeal(gymId!, memberId!, { description }, idem.keyFor(description)),
    onSuccess: idem.done,
    onSettled: refreshUsage,
  });
}

/**
 * AI estimate of a meal photo (upload, then analyse), with the uploaded photo's URL to log the meal with. Counts
 * toward the monthly photo limit.
 */
export function useAnalyseMealPhoto() {
  const { gymId, memberId } = useIds();
  const refreshUsage = useRefreshAfterAi();
  // Keyed by the photo picked, not the upload: a retry uploads again (a new URL) but mustn't be charged twice.
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: async (photoUri: string): Promise<MealAnalysis & { photoUrl: string }> => {
      const key = idem.keyFor(photoUri);
      const { url } = await aiService.uploadFoodPhoto(gymId!, memberId!, photoUri);
      return { ...(await aiService.analyseMeal(gymId!, memberId!, { photoUrl: url }, key)), photoUrl: url };
    },
    onSuccess: idem.done,
    onSettled: refreshUsage,
  });
}

/** One meal that fits what is left of today's plan. Counts toward the meal-suggestion limit. */
export function useMealIdea() {
  const { gymId, memberId } = useIds();
  const refreshUsage = useRefreshAfterAi();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: async (style?: MealStyle): Promise<MealPlan> => {
      const params = { mode: 'SINGLE_MEAL' as const, style };
      const res = await aiService.getMealSuggestion(gymId!, memberId!, params, idem.keyFor(params));
      return JSON.parse(res.suggestion) as MealPlan;
    },
    onSuccess: idem.done,
    onSettled: refreshUsage,
  });
}

const oneDecimal = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 10) / 10);

export interface MealInput {
  description: string;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
}

// The API takes whole calories and macros with at most one decimal; AI estimates and typed values can have more,
// so round here once for every caller.
function roundedNumbers(data: Partial<MealInput>) {
  return {
    calories: data.calories === undefined ? undefined : Math.round(data.calories),
    proteinG: oneDecimal(data.proteinG),
    carbsG: oneDecimal(data.carbsG),
    fatG: oneDecimal(data.fatG),
  };
}

/**
 * After a meal is added, edited or deleted: every day's log and the recent meals, every day's totals (the
 * nutrition screen, Home's today card, and the meal idea's "kcal left" read these), and the progress calendar.
 */
function useRefreshMeals() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: [...nutritionKeys.all, 'food-logs'] });
    queryClient.invalidateQueries({ queryKey: [...fitnessPlanKeys.all, 'daily'] });
    // Every cached month of the progress calendar: an edited or deleted meal's day isn't known here as a gym date.
    queryClient.invalidateQueries({ queryKey: fitnessPlanKeys.allCalendars() });
  };
}

/**
 * Logs a meal now, or on an earlier day (`date`, YYYY-MM-DD in the gym's timezone, within the edit window).
 * `photoUrl` is the uploaded photo of a photo-logged meal.
 */
export function useLogFood() {
  const { gymId, memberId } = useIds();
  const refresh = useRefreshMeals();
  // Adding or editing a meal can award a nutrition badge before the API responds; deleting never takes one away.
  const refreshBadges = useRefreshEarnedBadges();
  const idem = useIdempotencyKey();
  return useMutation<FoodLog, Error, MealInput & { date?: string; photoUrl?: string }>({
    mutationFn: (vars) => {
      const { date, photoUrl, ...data } = vars;
      return aiService.logFood(
        gymId!,
        memberId!,
        { description: data.description, ...roundedNumbers(data), date, photoUrl },
        idem.keyFor(vars),
      );
    },
    onSuccess: () => {
      idem.done();
      refresh();
      refreshBadges();
    },
  });
}

export function useUpdateFoodLog() {
  const { gymId, memberId } = useIds();
  const refresh = useRefreshMeals();
  const refreshBadges = useRefreshEarnedBadges();
  return useMutation<FoodLog, Error, { logId: string; data: Partial<MealInput> }>({
    mutationFn: ({ logId, data }) =>
      aiService.updateFoodLog(gymId!, memberId!, logId, { description: data.description, ...roundedNumbers(data) }),
    onSuccess: refreshBadges,
    // A 404 means it's gone; refresh either way so the list matches.
    onSettled: refresh,
  });
}

export function useDeleteFoodLog() {
  const { gymId, memberId } = useIds();
  const refresh = useRefreshMeals();
  return useMutation<void, Error, string>({
    mutationFn: (logId) => aiService.deleteFoodLog(gymId!, memberId!, logId),
    // A 404 means it was already gone; refresh either way so the list matches.
    onSettled: refresh,
  });
}
