import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { Permission, SessionEndReason } from '../../../../common/enums';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';

@Injectable()
export class RemoveMemberUseCase {
  constructor(
    private readonly repo: MembersRepository,
    private readonly sessions: SessionRevocationService,
  ) {}

  async execute(gymId: string, memberId: string, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.MEMBERS_DELETE);

    const member = await this.repo.findMemberById(memberId, gymId);
    if (!member) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');

    const result = await this.repo.removeMember(memberId, gymId);
    await this.sessions.endGymSessions(member.user.id, gymId, SessionEndReason.MEMBER_REMOVED);
    return result;
  }
}
