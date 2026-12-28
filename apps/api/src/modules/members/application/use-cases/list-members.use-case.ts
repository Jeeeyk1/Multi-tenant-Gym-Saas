import { Injectable } from '@nestjs/common';
import { MembersRepository, type MemberListFilters } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission, hasPermission } from '../../../../common/auth/authorization';
import { MemberStatus, Permission } from '../../../../common/enums';
import { addDays, localDate } from '../../../../common/time/local-date';
import { visibleMember } from '../../domain/member-visibility';
import { effectiveMemberStatus } from '../../domain/membership-expiry';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

@Injectable()
export class ListMembersUseCase {
  constructor(private readonly repo: MembersRepository) {}

  async execute(
    gymId: string,
    query: { page?: number; limit?: number; search?: string; status?: MemberStatus; expiringWithinDays?: number },
    caller: AuthenticatedUser,
    now: Date = new Date(),
  ) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.MEMBERS_VIEW);

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, query.limit ?? DEFAULT_LIMIT));
    const skip = (page - 1) * limit;

    // Filtering by expiry would reveal expiry dates, which only members.details may see.
    if (query.expiringWithinDays) assertPermission(caller, Permission.MEMBERS_DETAILS);

    // Statuses are the ones memberships have now, in the gym's dates: an ACTIVE row past its expiry date lists and
    // filters as EXPIRED before the expiry job writes it (BUG-0200).
    const timeZone = await this.repo.getGymTimezone(gymId);
    const today = localDate(now, timeZone);
    // Trainers (no members.details) only see names, so they may only search by name: matching
    // on email or membership number would reveal details they can't otherwise see.
    const filters: MemberListFilters = {
      search: query.search,
      status: query.status,
      today,
      matchDetails: hasPermission(caller, Permission.MEMBERS_DETAILS),
    };

    if (query.expiringWithinDays) {
      // Same window as GET members/expiring: the gym's local dates, today included.
      filters.status = query.status ?? MemberStatus.ACTIVE;
      filters.expiryFrom = today;
      filters.expiryTo = addDays(today, query.expiringWithinDays - 1);
    }

    const [data, total] = await Promise.all([
      this.repo.listMembers(gymId, skip, limit, filters),
      this.repo.countMembers(gymId, filters),
    ]);

    return {
      data: data.map((member) =>
        visibleMember({ ...member, status: effectiveMemberStatus(member, timeZone, now) }, caller),
      ),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
