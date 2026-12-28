import { Injectable } from '@nestjs/common';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission, RenewalDueRange } from '../../../../common/enums';
import { localDate } from '../../../../common/time/local-date';
import { dueWindows } from '../../domain/renewals-due';
import { effectiveMemberStatus, expiryCalendarDate } from '../../domain/membership-expiry';

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

/**
 * The staff renewals work queue: memberships expiring soon or recently expired, soonest expiry first, in the gym's
 * local dates. Each row has the member's plan (the renew dialog prefills its price) and their last visit.
 */
@Injectable()
export class ListRenewalsDueUseCase {
  constructor(private readonly repo: MembersRepository) {}

  async execute(
    gymId: string,
    query: { range?: RenewalDueRange; page?: number; limit?: number },
    caller: AuthenticatedUser,
    now: Date = new Date(),
  ) {
    assertGymAccess(caller, gymId);
    // Expiry dates, plans and prices are member details, as on the renewals history.
    assertPermission(caller, Permission.MEMBERS_DETAILS);

    const range = query.range ?? RenewalDueRange.ALL;
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, query.limit ?? DEFAULT_LIMIT));
    const timeZone = await this.repo.getGymTimezone(gymId);
    const today = localDate(now, timeZone);
    const windows = dueWindows(range, today);

    const [rows, total] = await Promise.all([
      this.repo.listRenewalsDue(gymId, windows, (page - 1) * limit, limit),
      this.repo.countRenewalsDue(gymId, windows),
    ]);

    return {
      range,
      today,
      data: rows.map(({ checkIns, expiryDate, ...member }) => ({
        ...member,
        // An ACTIVE row past its expiry date is EXPIRED now, before the expiry job writes it (BUG-0200).
        status: effectiveMemberStatus({ status: member.status, expiryDate }, timeZone, now),
        expiryDate: expiryCalendarDate(expiryDate),
        lastCheckInAt: checkIns[0]?.checkedInAt ?? null,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
