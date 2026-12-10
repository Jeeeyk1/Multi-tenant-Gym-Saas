'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import type { MemberListItem, StaffCheckIn } from '@/types/api';

export async function checkOutMember(gymId: string, checkinId: string): Promise<void> {
  await api.patch(`/gyms/${gymId}/checkins/${checkinId}/checkout`);
  revalidatePath('/dashboard');
}

export async function checkInMember(gymId: string, memberId: string): Promise<{ error?: string }> {
  try {
    await api.post<StaffCheckIn>(`/gyms/${gymId}/checkins`, {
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

export async function loadMembers(gymId: string, search = ''): Promise<MemberListItem[]> {
  const params = new URLSearchParams({ page: '1', limit: String(CHECK_IN_PICKER_LIMIT) });
  if (search.trim()) params.set('search', search.trim());
  const data = await api.get<{ data: MemberListItem[] }>(`/gyms/${gymId}/members?${params}`);
  return data.data;
}
