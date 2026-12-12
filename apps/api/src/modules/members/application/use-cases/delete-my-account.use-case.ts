import { Inject, Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ForbiddenError, NotFoundError, TooManyRequestsError } from '../../../../common/errors';
import { assertGymAccess } from '../../../../common/auth/authorization';
import { MemberStatus, SessionEndReason } from '../../../../common/enums';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { STORAGE_PORT, type StoragePort } from '../../../../common/adapters/storage/storage.port';
import { MembersRepository } from '../../infrastructure/persistence/members.repository';
import { CacheService } from '../../../../common/cache/cache.service';
import { SessionRevocationService } from '../../../identity/application/services/session-revocation.service';
import { leaderboardCacheKey } from '../../../leaderboard/application/leaderboard-cache';

// Password attempts per person, so this can't be used to guess a password.
const ATTEMPT_LIMIT = 5;
const ATTEMPT_WINDOW_SECONDS = 15 * 60;

export interface DeleteMyAccountResult {
  /** False when the login stays (the person is also staff, an owner, or a member elsewhere). */
  loginDeleted: boolean;
}

/**
 * A member deletes their own account (App Store / Play requirement). Their personal, health and
 * chat data is deleted; renewals and check-ins stay without a name for the gym's records. Only
 * the member side goes: a staff or owner login stays until the owner removes it.
 */
@Injectable()
export class DeleteMyAccountUseCase {
  private readonly logger = new Logger(DeleteMyAccountUseCase.name);

  constructor(
    private readonly repo: MembersRepository,
    private readonly rateLimiter: RateLimiterService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
    private readonly cache: CacheService,
    private readonly sessions: SessionRevocationService,
  ) {}

  async execute(gymId: string, password: string, caller: AuthenticatedUser): Promise<DeleteMyAccountResult> {
    assertGymAccess(caller, gymId);

    const allowed = await this.rateLimiter.hit(`members:delete-account:${caller.sub}`, ATTEMPT_LIMIT, ATTEMPT_WINDOW_SECONDS);
    if (!allowed) throw new TooManyRequestsError('Too many attempts. Please try again in a few minutes.', 'RATE_LIMITED');

    const member = await this.repo.findMemberForDeletion(gymId, caller.sub);
    if (!member || member.status === MemberStatus.DELETED) {
      throw new NotFoundError('Member record not found', 'MEMBER_NOT_FOUND');
    }

    const passwordOk = member.passwordHash !== null && (await bcrypt.compare(password, member.passwordHash));
    if (!passwordOk) {
      this.logger.warn(`account deletion refused: wrong password gym=${gymId} user=${caller.sub}`);
      throw new ForbiddenError('That password is not right.', 'INVALID_PASSWORD');
    }

    const anonymiseLogin = !member.keepsLogin;
    const result = await this.repo.anonymiseMember(member.memberId, caller.sub, {
      gymId,
      anonymiseLogin,
      isStaffHere: member.isStaffHere,
    });
    if (!result) throw new NotFoundError('Member record not found', 'MEMBER_NOT_FOUND');
    this.logger.log(
      `account deleted gym=${gymId} member=${member.memberId} user=${caller.sub} loginDeleted=${anonymiseLogin} photos=${result.photoUrls.length}`,
    );

    // After the commit, and best effort: a leftover image or cache entry is better than an account
    // that can't be deleted. Sessions end before the response, so an open chat socket stops
    // receiving and the app's follow-up call gets a 401.
    await Promise.all([
      this.cache.del(leaderboardCacheKey(gymId)),
      // Staff here keep their login; their next refresh no longer includes the member role.
      member.isStaffHere ? Promise.resolve() : this.sessions.endGymSessions(caller.sub, gymId, SessionEndReason.ACCOUNT_DELETED),
    ]);

    // Cloud storage can take longer than the app waits, so photos are removed after the response.
    void this.deleteStoredPhotos(gymId, member.memberId, result.photoUrls);
    return { loginDeleted: anonymiseLogin };
  }

  /** Runs after the response; never throws, every failure is logged. */
  private async deleteStoredPhotos(gymId: string, memberId: string, photoUrls: string[]): Promise<void> {
    // Started and finished lines, so a clean-up lost to a restart shows up as a start with no finish.
    this.logger.log(`photo clean-up started gym=${gymId} member=${memberId} photos=${photoUrls.length}`);
    try {
      await Promise.all([
        ...photoUrls.map((url) => this.deletePhoto(url, gymId, memberId)),
        this.deleteMemberUploads(gymId, memberId),
      ]);
      this.logger.log(`photo clean-up finished gym=${gymId} member=${memberId}`);
    } catch (err) {
      this.logger.error(`photo clean-up failed gym=${gymId} member=${memberId}`, err instanceof Error ? err.stack : String(err));
    }
  }

  /** Everything under the member's own folder, including food photos never attached to a meal or whose meal was deleted. */
  private async deleteMemberUploads(gymId: string, memberId: string): Promise<void> {
    try {
      const deleted = await this.storage.deleteImagesByPrefix(`members/${memberId}/`);
      this.logger.log(`member uploads deleted gym=${gymId} member=${memberId} count=${deleted}`);
    } catch (err) {
      this.logger.error(`member uploads not deleted gym=${gymId} member=${memberId}`, err instanceof Error ? err.stack : String(err));
    }
  }

  private async deletePhoto(url: string, gymId: string, memberId: string): Promise<void> {
    // Only the folders this member's uploads go to (see upload-food-photo and upload-pr-photo).
    const folders = [`members/${memberId}`, `gyms/${gymId}/leaderboard`];
    try {
      const deleted = await this.storage.deleteImageByUrl(url, folders);
      if (!deleted) this.logger.warn(`photo left in place (not in this member's folders, or already gone) member=${memberId}`);
    } catch (err) {
      this.logger.error(`photo not deleted member=${memberId}`, err instanceof Error ? err.stack : String(err));
    }
  }
}
