import type { StatusTone } from '@gym-saas/ui';
import type { MemberListItem } from '@/types/api';

export const MEMBER_STATUS_TONE: Record<MemberListItem['status'], StatusTone> = {
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  EXPIRED: 'danger',
  DELETED: 'neutral',
};

/** For untyped status text, e.g. AI results. Unknown values are neutral. */
export function memberStatusTone(status: string): StatusTone {
  return Object.hasOwn(MEMBER_STATUS_TONE, status) ? MEMBER_STATUS_TONE[status as MemberListItem['status']] : 'neutral';
}
