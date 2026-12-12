import { api, SLOW_REQUEST_TIMEOUT_MS, type ApiErrorFields } from './api';
import { DeleteAccountErrorCode } from '../constants/enums';
import type {
  GymMember,
  CheckIn,
  MemberProfile,
  MemberProfileUpdate,
  MemberBadge,
  MembershipRenewal,
  EquippedBadgeRow,
  MemberPrivacy,
  PublicActiveCheckinsResult,
} from '../types';

/** After a delete that timed out: how often, and how far apart, to check whether it went through. */
const DELETE_CHECK_ATTEMPTS = 5;
const DELETE_CHECK_INTERVAL_MS = 3_000;

export const memberService = {
  getMyMember: (gymId: string) =>
    api.get<GymMember>(`/gyms/${gymId}/members/me`),

  getMyCheckIns: (gymId: string, limit = 7) =>
    api.get<CheckIn[]>(`/gyms/${gymId}/checkins/me?limit=${limit}`),

  selfCheckIn: (gymId: string) =>
    api.post<CheckIn>(`/gyms/${gymId}/checkins`, { method: 'APP_SELF_CHECKIN' }),

  /** The member's check-in streak in the gym's local days (same rule as the streak badges). */
  getMyCheckinStreak: (gymId: string) => api.get<{ streak: number }>(`/gyms/${gymId}/checkins/me/streak`),

  /** Members may close their own active check-in; the API checks ownership. */
  selfCheckOut: (gymId: string, checkinId: string) =>
    api.patch<Pick<CheckIn, 'id' | 'checkedOutAt'>>(`/gyms/${gymId}/checkins/${checkinId}/checkout`),

  getMyProfile: (gymId: string) =>
    api.get<MemberProfile>(`/gyms/${gymId}/members/me/profile`),

  updateMyProfile: (gymId: string, data: MemberProfileUpdate) =>
    api.patch<MemberProfile>(`/gyms/${gymId}/members/me/profile`, data),

  /** Deletes the member side of the account. `loginDeleted` is false when a staff login (or another gym) keeps it. */
  /** Slow timeout: the API anonymises several tables in one transaction and ends the sessions before it answers. */
  deleteMyAccount: (gymId: string, password: string) =>
    api.post<{ loginDeleted: boolean }>(`/gyms/${gymId}/members/me/delete-account`, { password }, { timeoutMs: SLOW_REQUEST_TIMEOUT_MS }),

  /**
   * After a delete that timed out, whether it went through:
   * - `deleted`: the member record is no longer this login's (404 MEMBER_NOT_FOUND), the only proof;
   * - `signed-out`: the session is gone (401), which can also happen for an unrelated reason, so it proves nothing;
   * - `unknown`: anything else, including no connection. A retry gets MEMBER_NOT_FOUND if the delete went through.
   */
  checkMyAccountDeleted: async (gymId: string): Promise<'deleted' | 'signed-out' | 'unknown'> => {
    // The timed-out delete can still be running on the server, and a check sent now may be answered first
    // (BUG-0131), so look a few times before giving up.
    for (let attempt = 0; attempt < DELETE_CHECK_ATTEMPTS; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, DELETE_CHECK_INTERVAL_MS));
      try {
        await api.get<GymMember>(`/gyms/${gymId}/members/me`);
      } catch (err: unknown) {
        const e = err as ApiErrorFields;
        if (e.code === DeleteAccountErrorCode.MEMBER_NOT_FOUND) return 'deleted';
        if (e.statusCode === 401) return 'signed-out';
      }
    }
    return 'unknown';
  },

  registerDeviceToken: (gymId: string, token: string, platform: 'ios' | 'android') =>
    api.post<void>(`/gyms/${gymId}/members/me/device-token`, { token, platform }),

  /** Stops pushes to this device for this member (on sign-out). Short timeout: sign-out must not wait on it. */
  unregisterDeviceToken: (gymId: string, token: string) =>
    api.delete<void>(`/gyms/${gymId}/members/me/device-token`, { timeoutMs: 5_000 }, { token }),

  getMyBadges: (gymId: string) =>
    api.get<MemberBadge[]>(`/gyms/${gymId}/badges/my`),

  getMyRenewals: (gymId: string) =>
    api.get<MembershipRenewal[]>(`/gyms/${gymId}/members/me/renewals`),

  getEquippedBadges: (gymId: string) =>
    api.get<EquippedBadgeRow[]>(`/gyms/${gymId}/badges/equipped`),

  equipBadge: (gymId: string, badgeId: string, equipped: boolean) =>
    api.patch<void>(`/gyms/${gymId}/badges/my/${badgeId}`, { equipped }),

  getActivePublicCheckins: (gymId: string) =>
    api.get<PublicActiveCheckinsResult>(`/gyms/${gymId}/checkins/active-public`),

  updateMyPrivacy: (gymId: string, patch: Partial<MemberPrivacy>) =>
    api.patch<MemberPrivacy>(`/gyms/${gymId}/members/me/privacy`, patch),
};
