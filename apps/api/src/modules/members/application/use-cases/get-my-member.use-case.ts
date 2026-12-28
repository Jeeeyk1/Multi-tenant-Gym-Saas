import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess } from '../../../../common/auth/authorization';
import { effectiveMemberStatus } from '../../domain/membership-expiry';

@Injectable()
export class GetMyMemberUseCase {
  constructor(private readonly repo: MembersRepository) {}

  async execute(gymId: string, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);

    const member = await this.repo.findFullMemberByUserId(gymId, caller.sub);
    if (!member) {
      throw new NotFoundError('Member record not found', 'MEMBER_NOT_FOUND');
    }

    // The status the member is in today: an ACTIVE membership past its expiry date (gym's day) reads EXPIRED before
    // the nightly job writes it, so Home, Membership and Check in agree.
    const timeZone = await this.repo.getGymTimezone(gymId);
    const { membershipPlan, ...rest } = member;
    return { ...rest, status: effectiveMemberStatus(member, timeZone), plan: membershipPlan };
  }
}
