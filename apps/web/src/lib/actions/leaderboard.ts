'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { actionGym } from '@/lib/session-gym';

const SUBMISSION_NOT_FOUND = 'This submission is no longer pending.';

export async function approveSubmission(submissionId: string): Promise<{ error?: string }> {
  const t = await actionGym([submissionId], SUBMISSION_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.patch(`/gyms/${t.gymId}/leaderboard/submissions/${encodeURIComponent(submissionId)}/approve`, {});
    revalidatePath('/dashboard/leaderboard/pending');
    revalidatePath('/dashboard/leaderboard');
    return {};
  } catch (err: unknown) {
    const e = err as { message?: string };
    return { error: e.message ?? 'Failed to approve submission.' };
  }
}

export async function rejectSubmission(submissionId: string, reason: string): Promise<{ error?: string }> {
  const t = await actionGym([submissionId], SUBMISSION_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.patch(`/gyms/${t.gymId}/leaderboard/submissions/${encodeURIComponent(submissionId)}/reject`, { reason });
    revalidatePath('/dashboard/leaderboard/pending');
    return {};
  } catch (err: unknown) {
    const e = err as { message?: string };
    return { error: e.message ?? 'Failed to reject submission.' };
  }
}

export async function updateLeaderboardConfig(
  exercises: { exerciseId: string; isActive: boolean; displayOrder: number }[],
): Promise<{ error?: string }> {
  if (!Array.isArray(exercises)) return { error: 'Invalid leaderboard.' };
  const t = await actionGym(exercises.map((e) => e?.exerciseId), 'Exercise not found.');
  if ('error' in t) return t;
  try {
    await api.put(`/gyms/${t.gymId}/leaderboard/config`, { exercises });
    revalidatePath('/dashboard/leaderboard/config');
    revalidatePath('/dashboard/leaderboard');
    return {};
  } catch (err: unknown) {
    const e = err as { message?: string };
    return { error: e.message ?? 'Failed to update config.' };
  }
}
