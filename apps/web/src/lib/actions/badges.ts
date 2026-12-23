'use server';

import { revalidatePath } from 'next/cache';
import type { BadgeCategory } from '@gym-saas/contracts';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { actionGym } from '@/lib/session-gym';
import type { LadderWeights } from '@/types/api';

export async function createCustomBadge(
  data: { name: string; description?: string; icon: string; color: string; category: BadgeCategory },
): Promise<{ error?: string }> {
  const t = await actionGym([]);
  if ('error' in t) return t;
  try {
    await api.post(`/gyms/${t.gymId}/badges/custom`, data);
    revalidatePath('/dashboard/badges');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to create custom badge.') };
  }
}

/** Turns a lift's bronze/silver/gold ladder on (with these weights) or off. */
export async function saveLadder(
  exerciseId: string,
  data: { enabled: true; weights: LadderWeights } | { enabled: false },
): Promise<{ error?: string }> {
  const t = await actionGym([exerciseId], 'Exercise not found.');
  if ('error' in t) return t;
  try {
    const body = data.enabled
      ? { enabled: true, bronzeKg: data.weights.BRONZE, silverKg: data.weights.SILVER, goldKg: data.weights.GOLD }
      : { enabled: false };
    await api.put(`/gyms/${t.gymId}/badges/ladders/${encodeURIComponent(exerciseId)}`, body);
    revalidatePath('/dashboard/badges');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to save the ladder.') };
  }
}

export async function awardBadge(
  memberId: string,
  data: { customBadgeId: string; proofUrl?: string; proofNotes?: string },
): Promise<{ error?: string }> {
  // Anyone can call an action with any arguments, so `data` may be missing.
  const t = await actionGym([memberId, data?.customBadgeId], 'Member or badge not found.');
  if ('error' in t) return t;
  try {
    await api.post(`/gyms/${t.gymId}/badges/award`, { ...data, memberId });
    revalidatePath(`/dashboard/members/${encodeURIComponent(memberId)}`);
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to award badge.') };
  }
}
