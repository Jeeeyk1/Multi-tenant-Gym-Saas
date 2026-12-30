import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { MemberStatus, Permission } from '../../../../common/enums';
import { effectiveMemberStatus, hasMembershipExpired } from '../../domain/membership-expiry';

const REACTIVATABLE = [MemberStatus.SUSPENDED, MemberStatus.EXPIRED];

@Injectable()
export class ReactivateMemberUseCase {
  constructor(private readonly repo: MembersRepository) {}

  async execute(gymId: string, memberId: string, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.MEMBERS_EDIT);

    const member = await this.repo.findMemberById(memberId, gymId);
    if (!member) {
      throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    }

    if (member.status === MemberStatus.DELETED) {
      throw new ConflictError('This member was removed or deleted their account', 'MEMBER_DELETED');
    }

    // Dates are the gym's calendar days. An ACTIVE row past its expiry date is expired already (the nightly job
    // hasn't run yet), so it gets MEMBERSHIP_EXPIRED below rather than ALREADY_ACTIVE.
    const timeZone = await this.repo.getGymTimezone(gymId);
    if (effectiveMemberStatus(member, timeZone) === MemberStatus.ACTIVE) {
      throw new ConflictError('Member is already active', 'ALREADY_ACTIVE');
    }

    // Reactivating lifts a suspension; it doesn't extend a membership. With the expiry date passed the member
    // would show as active but still be refused at check-in, so a lapsed membership comes back through a
    // renewal (core-flows §5, §13), which sets the new expiry and the status together.
    if (hasMembershipExpired(member.expiryDate, timeZone)) {
      throw new ConflictError('Membership has expired. Renew it to reactivate the member', 'MEMBERSHIP_EXPIRED');
    }

    // Conditional, so a deletion or another status change that lands in between is never overwritten.
    const result = await this.repo.updateStatusIf(memberId, gymId, MemberStatus.ACTIVE, REACTIVATABLE);
    if (!result) throw new ConflictError('The member changed in the meantime. Reload and try again.', 'MEMBER_STATUS_CHANGED');
    return result;
  }
}
