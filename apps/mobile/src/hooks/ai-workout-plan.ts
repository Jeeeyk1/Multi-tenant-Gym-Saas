import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { aiService } from '../services/ai.service';
import { useMyMember } from './members';
import type { WorkoutDay, WorkoutWeekPlan } from '../types';

export interface SavedWorkoutPlan {
  plan: WorkoutWeekPlan;
  generatedAt: string;
}

export const aiWorkoutPlanKeys = {
  all: ['ai-workout-plan'] as const,
  latest: (gymId: string | undefined, memberId: string | undefined) =>
    [...aiWorkoutPlanKeys.all, 'latest', { gymId, memberId }] as const,
};

/** The AI returns the plan as a JSON string; null when it can't be read or has no days. */
export function parseWorkoutPlan(suggestion: string): WorkoutWeekPlan | null {
  try {
    const plan = JSON.parse(suggestion) as WorkoutWeekPlan;
    return Array.isArray(plan.weekPlan) && plan.weekPlan.length > 0 ? plan : null;
  } catch {
    return null;
  }
}

function useMemberIds() {
  const { user } = useAuth();
  return { gymId: user?.gymId, memberId: useMyMember().data?.id };
}

/** The member's latest AI week plan, or null when there is none (or it can't be read). */
export function useLatestWorkoutPlan() {
  const { gymId, memberId } = useMemberIds();
  return useQuery({
    queryKey: aiWorkoutPlanKeys.latest(gymId, memberId),
    queryFn: async (): Promise<SavedWorkoutPlan | null> => {
      const saved = await aiService.getLatestWorkoutPlan(gymId!, memberId!);
      const plan = saved ? parseWorkoutPlan(saved.suggestion) : null;
      return plan && saved ? { plan, generatedAt: saved.generatedAt } : null;
    },
    enabled: Boolean(gymId && memberId),
  });
}

/** Writes a newly generated or edited plan into the cache, so every screen showing it updates. */
export function useSetLatestWorkoutPlan() {
  const { gymId, memberId } = useMemberIds();
  const queryClient = useQueryClient();
  return useCallback(
    (update: (current: SavedWorkoutPlan | null) => SavedWorkoutPlan | null) => {
      queryClient.setQueryData<SavedWorkoutPlan | null>(aiWorkoutPlanKeys.latest(gymId, memberId), (old) =>
        update(old ?? null),
      );
    },
    [gymId, memberId, queryClient],
  );
}

/** Today's day in a week plan, matched by weekday name the same way the AI screen does. */
export function todaysPlanDay(plan: WorkoutWeekPlan | null | undefined): WorkoutDay | null {
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  return plan?.weekPlan.find((d) => d.day === today) ?? null;
}
