import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { assertGymAccess, assertPermission } from '../../../../common/auth/authorization';
import { MemberStatus, Permission, SessionEndReason } from '../../../../common/enums';
import { STORAGE_PORT, type StoragePort } from '../../../../common/adapters/storage/storage.port';
import { CacheService } from '../../../../common/cache/cache.service';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { leaderboardCacheKey } from '../../../leaderboard/application/leaderboard-cache';
import { MemberPhotoCleanup } from '../member-photo-cleanup';

export interface RemoveMemberResult {
  /** False when the login stays (the person is also staff, an owner, or a member elsewhere). */
  userDeleted: boolean;
}

/**
 * Staff remove a member. Handled like a member deleting their own account (see DeleteMyAccountUseCase): personal,
 * health and chat data go, renewals and check-ins stay without a name, and the login is anonymised when nothing
 * else uses it. Their sessions at this gym always end.
 */
@Injectable()
export class RemoveMemberUseCase {
  private readonly logger = new Logger(RemoveMemberUseCase.name);
  private readonly photos: MemberPhotoCleanup;

  constructor(
    private readonly repo: MembersRepository,
    private readonly sessions: SessionRevocationService,
    @Inject(STORAGE_PORT) storage: StoragePort,
    private readonly cache: CacheService,
  ) {
    this.photos = new MemberPhotoCleanup(storage, this.logger);
  }

  async execute(gymId: string, memberId: string, caller: AuthenticatedUser): Promise<RemoveMemberResult> {
    assertGymAccess(caller, gymId);
    assertPermission(caller, Permission.MEMBERS_DELETE);

    const member = await this.repo.findMemberForRemoval(memberId, gymId);
    if (!member) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    if (member.status === MemberStatus.DELETED) {
      throw new ConflictError('This member was removed or deleted their account', 'MEMBER_DELETED');
    }

    const anonymiseLogin = !member.keepsLogin;
    const result = await this.repo.anonymiseMember(member.memberId, member.userId, {
      gymId,
      anonymiseLogin,
      isStaffHere: member.isStaffHere,
    });
    // Deleted or removed by another request in the meantime.
    if (!result) throw new ConflictError('This member was already removed', 'MEMBER_DELETED');
    this.logger.log(
      `member removed gym=${gymId} member=${member.memberId} by=${caller.sub} loginDeleted=${anonymiseLogin} photos=${result.photoUrls.length}`,
    );

    await Promise.all([
      this.cache.del(leaderboardCacheKey(gymId)),
      this.sessions.endGymSessions(member.userId, gymId, SessionEndReason.MEMBER_REMOVED),
    ]);

    // Cloud storage can take longer than the web waits, so photos are removed after the response.
    void this.photos.run(gymId, member.memberId, result.photoUrls);
    return { userDeleted: anonymiseLogin };
  }
}
