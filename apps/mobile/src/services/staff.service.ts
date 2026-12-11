import { api } from './api';
import type { MemberStatus } from '../constants/enums';
import type { StaffCheckIn, MembersPage, MemberDetail, RenewalRecord, GymRenewal, StaffAnnouncement, MembershipPlan } from '../types';

/** Query for GET /gyms/:gymId/members. `expiringWithinDays` needs members.details. */
export interface MembersQuery {
  page: number;
  limit: number;
  search?: string;
  status?: MemberStatus;
  expiringWithinDays?: number;
}

export const staffService = {
  getActiveCheckIns: (gymId: string) =>
    api.get<StaffCheckIn[]>(`/gyms/${gymId}/checkins/active`),

  checkInManual: (gymId: string, memberId: string) =>
    api.post<StaffCheckIn>(`/gyms/${gymId}/checkins`, {
      method: 'MANUAL_STAFF',
      memberId,
    }),

  checkInQrScan: (gymId: string, qrCodeToken: string) =>
    api.post<StaffCheckIn>(`/gyms/${gymId}/checkins`, {
      method: 'QR_STAFF_SCAN',
      qrCodeToken,
    }),

  checkOut: (gymId: string, checkinId: string) =>
    api.patch<void>(`/gyms/${gymId}/checkins/${checkinId}/checkout`),

  /** One page of the gym's members, filtered and searched on the server. `limit` is at most 100. */
  getMembers: (gymId: string, { page, limit, search, status, expiringWithinDays }: MembersQuery) => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    if (expiringWithinDays) params.set('expiringWithinDays', String(expiringWithinDays));
    return api.get<MembersPage>(`/gyms/${gymId}/members?${params.toString()}`);
  },

  getMember: (gymId: string, memberId: string) =>
    api.get<MemberDetail>(`/gyms/${gymId}/members/${memberId}`),

  suspendMember: (gymId: string, memberId: string) =>
    api.patch<{ id: string; status: string }>(`/gyms/${gymId}/members/${memberId}/suspend`),

  reactivateMember: (gymId: string, memberId: string) =>
    api.patch<{ id: string; status: string }>(`/gyms/${gymId}/members/${memberId}/reactivate`),

  renewMembership: (
    gymId: string,
    memberId: string,
    dto: { amountPaid: number; planId?: string; paymentMethod?: string; notes?: string },
  ) => api.post<{ id: string }>(`/gyms/${gymId}/members/${memberId}/renew`, dto),

  listRenewals: (gymId: string, memberId: string) =>
    api.get<RenewalRecord[]>(`/gyms/${gymId}/members/${memberId}/renewals`),

  listGymRenewals: (gymId: string) =>
    api.get<GymRenewal[]>(`/gyms/${gymId}/renewals?limit=100`),

  listPlans: (gymId: string) =>
    api.get<MembershipPlan[]>(`/gyms/${gymId}/plans`),

  listAnnouncements: (gymId: string, status?: string) =>
    api.get<StaffAnnouncement[]>(
      `/gyms/${gymId}/announcements${status ? `?status=${status}` : ''}`,
    ),

  createAnnouncement: (
    gymId: string,
    dto: {
      title: string;
      content: string;
      isPinned?: boolean;
      publishAt?: string;
      expiresAt?: string;
    },
  ) => api.post<StaffAnnouncement>(`/gyms/${gymId}/announcements`, dto),

  archiveAnnouncement: (gymId: string, id: string) =>
    api.delete<StaffAnnouncement>(`/gyms/${gymId}/announcements/${id}`),

  updateAnnouncement: (
    gymId: string,
    id: string,
    dto: {
      title?: string;
      content?: string;
      isPinned?: boolean;
      publishAt?: string | null;
      expiresAt?: string | null;
    },
  ) => api.patch<StaffAnnouncement>(`/gyms/${gymId}/announcements/${id}`, dto),
};
