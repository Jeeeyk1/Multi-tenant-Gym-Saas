import { Injectable } from '@nestjs/common';
import { CheckInsRepository } from '../../infrastructure/persistence/check-ins.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission, hasPermission } from '../../../../common/auth/authorization';
import { addDays, localDate, startOfLocalDayUtc } from '../../../../common/time/local-date';
import { Permission } from '../../../../common/enums';
import { withoutMemberDetails } from '../../../../common/auth/member-details';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

@Injectable()
export class ListCheckinHistoryUseCase {
  constructor(private readonly repo: CheckInsRepository) {}

  async execute(
    gymId: string,
    query: { page?: number; limit?: number; search?: string; days?: number; memberId?: string },
    caller: AuthenticatedUser,
    now: Date = new Date(),
  ) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.CHECKINS_VIEW);

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, query.limit ?? DEFAULT_LIMIT));
    const skip = (page - 1) * limit;

    // "Last N days" means the gym's calendar days, so a visit at 1 AM local time lands on the right day.
    let since: Date | undefined;
    if (query.days) {
      const timeZone = await this.repo.getGymTimezone(gymId);
      since = startOfLocalDayUtc(addDays(localDate(now, timeZone), -(query.days - 1)), timeZone);
    }
    // Trainers see names only, so they may only search by name (not membership number).
    const filters = {
      search: query.search,
      since,
      memberId: query.memberId,
      matchDetails: hasPermission(caller, Permission.MEMBERS_DETAILS),
    };

    const [data, total] = await Promise.all([
      this.repo.listCheckinHistory(gymId, skip, limit, filters),
      this.repo.countCheckinHistory(gymId, filters),
    ]);

    return {
      data: withoutMemberDetails(data, caller),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
