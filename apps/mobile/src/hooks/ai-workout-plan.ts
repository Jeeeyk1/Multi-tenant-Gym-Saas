import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { aiService } from '../services/ai.service';
import { useMyMember } from './members';
import type { WorkoutDay, WorkoutWeekPlan } from '../types';

export const aiWorkoutPlanKeys = {
  all: ['ai-workout-plan'] as const,
  latest: (gymId: string | undefined, memberId: string | undefined) =>
    [...aiWorkoutPlanKeys.all, 'latest', { gymId, memberId }] as const,
};

function parsePlan(suggestion: string): WorkoutWeekPlan | null {
  try {
    const plan = JSON.parse(suggestion) as WorkoutWeekPlan;
    return Array.isArray(plan.weekPlan) && plan.weekPlan.length > 0 ? plan : null;
  } catch {
    return null;
  }
}

/** The member's latest AI week plan, or null when there is none (or it can't be read). */
export function useLatestWorkoutPlan() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const memberId = useMyMember().data?.id;
  return useQuery({
    queryKey: aiWorkoutPlanKeys.latest(gymId, memberId),
    queryFn: async () => {
      const saved = await aiService.getLatestWorkoutPlan(gymId!, memberId!);
      return saved ? parsePlan(saved.suggestion) : null;
    },
    enabled: Boolean(gymId && memberId),
  });
}

/** Today's day in a week plan, matched by weekday name the same way the AI screen does. */
export function todaysPlanDay(plan: WorkoutWeekPlan | null | undefined): WorkoutDay | null {
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  return plan?.weekPlan.find((d) => d.day === today) ?? null;
}
