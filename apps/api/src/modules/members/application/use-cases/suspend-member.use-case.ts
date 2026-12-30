import { Injectable } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { MemberStatus, Permission, SessionEndReason } from '../../../../common/enums';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';

const SUSPENDABLE = [MemberStatus.ACTIVE, MemberStatus.EXPIRED];

@Injectable()
export class SuspendMemberUseCase {
  constructor(
    private readonly repo: MembersRepository,
    private readonly sessions: SessionRevocationService,
  ) {}

  async execute(gymId: string, memberId: string, caller: AuthenticatedUser) {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.MEMBERS_SUSPEND);

    const member = await this.repo.findMemberById(memberId, gymId);
    if (!member) {
      throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    }

    if (member.status === MemberStatus.DELETED) {
      throw new ConflictError('This member was removed or deleted their account', 'MEMBER_DELETED');
    }

    if (member.status === MemberStatus.SUSPENDED) {
      throw new ConflictError('Member is already suspended', 'ALREADY_SUSPENDED');
    }

    // Conditional, so a deletion or another status change that lands in between is never overwritten.
    const result = await this.repo.updateStatusIf(memberId, gymId, MemberStatus.SUSPENDED, SUSPENDABLE);
    if (!result) throw new ConflictError('The member changed in the meantime. Reload and try again.', 'MEMBER_STATUS_CHANGED');
    // Staff who are also this member sign in again and keep their staff access, without the member role.
    await this.sessions.endGymSessions(member.user.id, gymId, SessionEndReason.MEMBER_SUSPENDED);
    return result;
  }
}
