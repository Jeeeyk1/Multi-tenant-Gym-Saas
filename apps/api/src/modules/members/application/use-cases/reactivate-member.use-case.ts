import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { MemberStatus, Permission } from '../../../../common/enums';
import { hasMembershipExpired } from '../../domain/membership-expiry';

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
      throw new ConflictError('This member deleted their account', 'MEMBER_DELETED');
    }

    if (member.status === MemberStatus.ACTIVE) {
      throw new ConflictError('Member is already active', 'ALREADY_ACTIVE');
    }

    // Reactivating lifts a suspension; it doesn't extend a membership. With the expiry date passed the member
    // would show as active but still be refused at check-in, so a lapsed membership comes back through a
    // renewal (core-flows §5, §13), which sets the new expiry and the status together.
    if (hasMembershipExpired(member.expiryDate)) {
      throw new ConflictError('Membership has expired. Renew it to reactivate the member', 'MEMBERSHIP_EXPIRED');
    }

    return this.repo.updateStatus(memberId, MemberStatus.ACTIVE);
  }
}
