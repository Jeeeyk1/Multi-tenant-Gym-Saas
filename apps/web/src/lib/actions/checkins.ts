'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { actionGym } from '@/lib/session-gym';
import type { MemberListItem, StaffCheckIn } from '@/types/api';

/** Throws when the check-out fails; the caller shows the toast. */
export async function checkOutMember(checkinId: string): Promise<void> {
  const t = await actionGym([checkinId], 'Check-in not found.');
  if ('error' in t) throw new Error(t.error);
  await api.patch(`/gyms/${t.gymId}/checkins/${encodeURIComponent(checkinId)}/checkout`);
  revalidatePath('/dashboard');
}

export async function checkInMember(memberId: string): Promise<{ error?: string }> {
  const t = await actionGym([memberId], 'Member not found.');
  if ('error' in t) return t;
  try {
    await api.post<StaffCheckIn>(`/gyms/${t.gymId}/checkins`, {
      method: 'MANUAL_STAFF',
      memberId,
    });
    revalidatePath('/dashboard');
    return {};
  } catch (err: unknown) {
    const e = err as { code?: string; message?: string };
    if (e.code === 'ALREADY_CHECKED_IN') return { error: 'This member is already checked in.' };
    if (e.code === 'MEMBER_NOT_ACTIVE') return { error: 'Member account is not active.' };
    if (e.code === 'MEMBERSHIP_EXPIRED') return { error: 'Membership has expired.' };
    return { error: 'Check-in failed. Please try again.' };
  }
}

/** Members to check in, searched on the server (the API returns at most 100 a page). */
const CHECK_IN_PICKER_LIMIT = 50;

export async function loadMembers(search = ''): Promise<MemberListItem[]> {
  const t = await actionGym([]);
  if ('error' in t) return [];
  const params = new URLSearchParams({ page: '1', limit: String(CHECK_IN_PICKER_LIMIT) });
  if (search.trim()) params.set('search', search.trim());
  const data = await api.get<{ data: MemberListItem[] }>(`/gyms/${t.gymId}/members?${params}`);
  return data.data;
}
