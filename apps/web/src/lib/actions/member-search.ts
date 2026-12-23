'use server';

import { api } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import type { MemberListItem } from '@/types/api';
import { SEARCH_MAX_LENGTH } from '@/lib/utils';

export interface MemberSearchResult {
  id: string;
  fullName: string;
  membershipNumber: string;
}

/** Enough to pick from in ⌘K; the full list is on the Members page. */
const PALETTE_RESULT_LIMIT = 8;
/** The API's limit for `search`. */

/**
 * ⌘K member search, by name, email or membership number, in the signed-in session's gym. The API checks the
 * caller may view members and narrows what they can match on; the permission check here only skips the call.
 */
export async function searchMembers(query: string): Promise<MemberSearchResult[]> {
  const search = query.trim().slice(0, SEARCH_MAX_LENGTH);
  const user = await getSessionUser();
  if (!search || !user?.gymId || !user.permissions.includes('members.view')) return [];

  const params = new URLSearchParams({ page: '1', limit: String(PALETTE_RESULT_LIMIT), search });
  const page = await api.get<{ data: MemberListItem[] }>(`/gyms/${user.gymId}/members?${params}`);
  return page.data.map((m) => ({ id: m.id, fullName: m.user.fullName, membershipNumber: m.membershipNumber }));
}
