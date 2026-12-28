import { timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../../common/errors';
import { CheckInsRepository } from '../../infrastructure/persistence/check-ins.repository';
import { isOutOfHours } from '../../domain/schedule-validator';
import { BadgesService } from '../../../badges/badges.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { MemberStatus, Permission } from '../../../../common/enums';
import { hasMembershipExpired } from '../../../members/domain/membership-expiry';

const VALID_METHODS = ['MANUAL_STAFF', 'QR_STAFF_SCAN', 'QR_SELF_SCAN', 'APP_SELF_CHECKIN'] as const;
type CheckInMethod = (typeof VALID_METHODS)[number];

const STAFF_METHODS: CheckInMethod[] = ['MANUAL_STAFF', 'QR_STAFF_SCAN'];
const SELF_METHODS: CheckInMethod[] = ['QR_SELF_SCAN', 'APP_SELF_CHECKIN'];

export interface CheckInInput {
  method: string;
  /** Required for MANUAL_STAFF */
  memberId?: string;
  /** Required for QR_STAFF_SCAN */
  qrCodeToken?: string;
}

@Injectable()
export class CheckInUseCase {
  constructor(
    private readonly repo: CheckInsRepository,
    private readonly badges: BadgesService,
  ) {}

  async execute(gymId: string, input: CheckInInput, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);

    const method = input.method as CheckInMethod;
    const isStaffMethod = (STAFF_METHODS as string[]).includes(method);
    const isSelfMethod = (SELF_METHODS as string[]).includes(method);

    if (isStaffMethod) {
      assertPermission(caller, Permission.CHECKINS_MANAGE);
    } else if (isSelfMethod) {
      assertPermission(caller, Permission.CHECKINS_SELF);
    }

    // Load gym context (timezone, schedules, auto_checkout_hours)
    const gym = await this.repo.findGymForCheckin(gymId);
    if (!gym || gym.status !== 'ACTIVE') {
      throw new NotFoundError('Gym not found or inactive', 'GYM_NOT_FOUND');
    }
    // A self scan proves the member is at the gym: the code they scanned must be this gym's check-in QR.
    if (method === 'QR_SELF_SCAN') assertGymQrToken(input.qrCodeToken, gym.checkinQrToken);

    // Resolve member record
    const member = await this.resolveMember(gymId, method, input, caller);
    if (!member) {
      throw new NotFoundError('Member not found in this gym', 'MEMBER_NOT_FOUND');
    }

    // Validate membership
    if (member.status !== MemberStatus.ACTIVE) {
      throw new ForbiddenError(
        `Member is not active (status: ${member.status})`,
        'MEMBER_NOT_ACTIVE',
      );
    }
    // Valid through the expiry date in the gym's timezone, not the server's (core-flows §7).
    if (hasMembershipExpired(member.expiryDate, gym.timezone)) {
      throw new ForbiddenError('Membership has expired', 'MEMBERSHIP_EXPIRED');
    }

    // Handle existing active check-in
    const existing = await this.repo.findActiveCheckin(member.id);
    if (existing) {
      const staleThreshold = new Date(Date.now() - gym.autoCheckoutHours * 60 * 60 * 1000);
      if (existing.checkedInAt < staleThreshold) {
        // Stale — auto-close before creating new check-in
        await this.repo.closeCheckin(existing.id, true);
      } else {
        throw new ConflictError('Member is already checked in', 'ALREADY_CHECKED_IN');
      }
    }

    const outOfHours = isOutOfHours(gym, new Date(), gym.timezone);
    const processedBy = isStaffMethod ? caller.sub : null;

    const checkin = await this.repo.createCheckin({
      memberId: member.id,
      gymId,
      method,
      processedBy,
      isOutOfHours: outOfHours,
    });
    // Another check-in for this member won the race since the check above.
    if (!checkin) throw new ConflictError('Member is already checked in', 'ALREADY_CHECKED_IN');

    // Fire-and-forget: badge errors must not fail the check-in
    void this.badges.checkAuto(member.id, gymId);

    return checkin;
  }

  private async resolveMember(
    gymId: string,
    method: CheckInMethod,
    input: CheckInInput,
    caller: AuthenticatedUser,
  ) {
    switch (method) {
      case 'MANUAL_STAFF': {
        if (!input.memberId) {
          throw new ForbiddenError('memberId is required for MANUAL_STAFF', 'MISSING_MEMBER_ID');
        }
        return this.repo.findMemberForCheckin(input.memberId, gymId);
      }
      case 'QR_STAFF_SCAN': {
        if (!input.qrCodeToken) {
          throw new ForbiddenError(
            'qrCodeToken is required for QR_STAFF_SCAN',
            'MISSING_QR_TOKEN',
          );
        }
        return this.repo.findMemberByQrToken(input.qrCodeToken, gymId);
      }
      case 'QR_SELF_SCAN':
      case 'APP_SELF_CHECKIN': {
        return this.repo.findMemberByUserId(caller.sub, gymId);
      }
    }
  }
}

function assertGymQrToken(scanned: string | undefined, expected: string | null): void {
  if (!scanned) throw new ForbiddenError('qrCodeToken is required for QR_SELF_SCAN', 'MISSING_QR_TOKEN');
  const a = Buffer.from(scanned);
  const b = Buffer.from(expected ?? '');
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new ForbiddenError('This is not the check-in code for this gym', 'INVALID_QR_TOKEN');
  }
}
