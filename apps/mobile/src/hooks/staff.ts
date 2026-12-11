import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { STALE } from '../lib/query-client';
import { staffService } from '../services/staff.service';
import type {
  MemberDetail,
  MembersPage,
  RenewalRecord,
  GymRenewal,
  StaffAnnouncement,
  StaffCheckIn,
  MembershipPlan,
} from '../types';
import type { MemberStatus } from '../constants/enums';

/** Filters for the staff member list. The API applies them, so they cover the whole gym, not one page. */
export interface StaffMemberFilters {
  search?: string;
  status?: MemberStatus;
  /** Active members whose membership ends within this many days. Needs members.details. */
  expiringWithinDays?: number;
}

/** "Expiring soon" on the dashboard and the Members filter, in days (today included). */
export const EXPIRING_SOON_DAYS = 7;
const MEMBERS_PAGE_SIZE = 30;

export const staffKeys = {
  all: ['staff'] as const,
  activeCheckIns: (gymId: string | undefined) =>
    [...staffKeys.all, 'checkIns', 'active', gymId] as const,
  // Everything under 'members' is invalidated together after a member changes.
  memberList: (gymId: string | undefined, filters: StaffMemberFilters) =>
    [...staffKeys.all, 'members', gymId, 'list', filters] as const,
  memberCount: (gymId: string | undefined, filters: StaffMemberFilters) =>
    [...staffKeys.all, 'members', gymId, 'count', filters] as const,
  memberSearch: (gymId: string | undefined, search: string, limit: number) =>
    [...staffKeys.all, 'members', gymId, 'search', { search, limit }] as const,
  member: (gymId: string | undefined, memberId: string) =>
    [...staffKeys.all, 'member', gymId, memberId] as const,
  renewals: (gymId: string | undefined, memberId: string) =>
    [...staffKeys.all, 'renewals', gymId, memberId] as const,
  gymRenewals: (gymId: string | undefined) =>
    [...staffKeys.all, 'gymRenewals', gymId] as const,
  plans: (gymId: string | undefined) =>
    [...staffKeys.all, 'plans', gymId] as const,
  announcements: (gymId: string | undefined, status?: string) =>
    [...staffKeys.all, 'announcements', { gymId, status }] as const,
};

// ── Check-ins ────────────────────────────────────────────────────────────────

export function useActiveCheckIns() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<StaffCheckIn[]>({
    queryKey: staffKeys.activeCheckIns(gymId),
    queryFn: () => staffService.getActiveCheckIns(gymId!),
    enabled: Boolean(gymId),
    staleTime: STALE.live,
    refetchOnWindowFocus: true,
  });
}

export function useCheckInManual() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.checkInManual(gymId, memberId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: staffKeys.activeCheckIns(gymId) });
    },
  });
}

export function useCheckInQrScan() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (qrCodeToken: string) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.checkInQrScan(gymId, qrCodeToken);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: staffKeys.activeCheckIns(gymId) });
    },
  });
}

export function useCheckOut() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (checkinId: string) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.checkOut(gymId, checkinId);
    },
    onMutate: async (checkinId) => {
      await queryClient.cancelQueries({ queryKey: staffKeys.activeCheckIns(gymId) });
      const previous = queryClient.getQueryData<StaffCheckIn[]>(
        staffKeys.activeCheckIns(gymId),
      );
      queryClient.setQueryData<StaffCheckIn[]>(
        staffKeys.activeCheckIns(gymId),
        (old) => old?.filter((c) => c.id !== checkinId) ?? [],
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(staffKeys.activeCheckIns(gymId), context.previous);
      }
    },
  });
}

// ── Members ──────────────────────────────────────────────────────────────────

/** The Members tab: pages of members, loaded as the list scrolls. */
export function useStaffMemberList(filters: StaffMemberFilters) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useInfiniteQuery<MembersPage>({
    queryKey: staffKeys.memberList(gymId, filters),
    queryFn: ({ pageParam }) =>
      staffService.getMembers(gymId!, { ...filters, page: pageParam as number, limit: MEMBERS_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined,
    enabled: Boolean(gymId),
    // Keep the last results on screen while a new search or filter loads, instead of flashing empty.
    placeholderData: keepPreviousData,
  });
}

/** How many members match `filters`: the API's total, from a one-row page. */
export function useStaffMemberCount(filters: StaffMemberFilters, enabled = true) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<MembersPage, Error, number>({
    queryKey: staffKeys.memberCount(gymId, filters),
    queryFn: () => staffService.getMembers(gymId!, { ...filters, page: 1, limit: 1 }),
    select: (page) => page.meta.total,
    enabled: enabled && Boolean(gymId),
  });
}

/** The first `limit` members matching `search` (all members when it's empty), for pickers. */
export function useStaffMemberSearch(search: string, { limit, enabled }: { limit: number; enabled: boolean }) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<MembersPage>({
    queryKey: staffKeys.memberSearch(gymId, search, limit),
    queryFn: () => staffService.getMembers(gymId!, { search: search || undefined, page: 1, limit }),
    enabled: enabled && Boolean(gymId),
    placeholderData: keepPreviousData,
  });
}

export function useStaffMember(memberId: string | undefined) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<MemberDetail>({
    queryKey: staffKeys.member(gymId, memberId ?? ''),
    queryFn: () => staffService.getMember(gymId!, memberId!),
    enabled: Boolean(gymId && memberId),
  });
}

/** `enabled` is false for callers who can't see payments (trainers), so the screen doesn't request them. */
export function useStaffRenewals(memberId: string | undefined, enabled = true) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<RenewalRecord[]>({
    queryKey: staffKeys.renewals(gymId, memberId ?? ''),
    queryFn: () => staffService.listRenewals(gymId!, memberId!),
    enabled: enabled && Boolean(gymId && memberId),
  });
}

export function useGymRenewals() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<GymRenewal[]>({
    queryKey: staffKeys.gymRenewals(gymId),
    queryFn: () => staffService.listGymRenewals(gymId!),
    enabled: Boolean(gymId),
  });
}

export function useGymPlans(enabled = true) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<MembershipPlan[]>({
    queryKey: staffKeys.plans(gymId),
    queryFn: () => staffService.listPlans(gymId!),
    enabled: enabled && Boolean(gymId),
    staleTime: STALE.static,
  });
}

export function useSuspendMember() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.suspendMember(gymId, memberId);
    },
    onSuccess: (_data, memberId) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.member(gymId, memberId) });
      queryClient.invalidateQueries({
        queryKey: [...staffKeys.all, 'members'],
      });
    },
  });
}

export function useReactivateMember() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.reactivateMember(gymId, memberId);
    },
    onSuccess: (_data, memberId) => {
      queryClient.invalidateQueries({ queryKey: staffKeys.member(gymId, memberId) });
      queryClient.invalidateQueries({
        queryKey: [...staffKeys.all, 'members'],
      });
    },
  });
}

export function useRenewMembership(memberId: string) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: {
      amountPaid: number;
      planId?: string;
      paymentMethod?: string;
      notes?: string;
    }) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.renewMembership(gymId, memberId, dto);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: staffKeys.member(gymId, memberId) });
      queryClient.invalidateQueries({ queryKey: staffKeys.renewals(gymId, memberId) });
      // Status and expiry changed, so the lists and the dashboard counts did too.
      queryClient.invalidateQueries({ queryKey: [...staffKeys.all, 'members'] });
    },
  });
}

// ── Staff announcements ──────────────────────────────────────────────────────

export function useStaffAnnouncements(status?: string) {
  const { user } = useAuth();
  const gymId = user?.gymId;
  return useQuery<StaffAnnouncement[]>({
    queryKey: staffKeys.announcements(gymId, status),
    queryFn: () => staffService.listAnnouncements(gymId!, status),
    enabled: Boolean(gymId),
  });
}

export function useCreateStaffAnnouncement() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: {
      title: string;
      content: string;
      isPinned?: boolean;
      publishAt?: string;
      expiresAt?: string;
    }) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.createAnnouncement(gymId, dto);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...staffKeys.all, 'announcements'],
      });
    },
  });
}

export function useArchiveStaffAnnouncement() {
  const { user } = useAuth();
  const gymId = user?.gymId;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => {
      if (!gymId) throw new Error('Not authenticated');
      return staffService.archiveAnnouncement(gymId, id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [...staffKeys.all, 'announcements'],
      });
    },
  });
}
