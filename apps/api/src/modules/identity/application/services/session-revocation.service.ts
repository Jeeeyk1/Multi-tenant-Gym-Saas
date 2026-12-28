import { Injectable, Logger } from '@nestjs/common';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { ChatSessionsService } from '../../../chat/application/chat-sessions.service';
import { SessionEndReason } from '../../../../common/enums';

/**
 * Ends a person's sessions at a gym when their access there is taken away (staff deactivated or
 * left without roles, membership suspended or removed, account deleted): their refresh tokens for
 * that gym are revoked, their push tokens there are deleted (so a signed-out phone gets no more of
 * the gym's pushes), and their open chat sockets for that gym are closed (on every API instance,
 * through the Redis adapter). The access token they hold expires within 15 minutes; the next
 * refresh fails or, if they still have other access here, signs them in again with less.
 */
@Injectable()
export class SessionRevocationService {
  private readonly logger = new Logger(SessionRevocationService.name);

  constructor(
    private readonly repo: IdentityRepository,
    private readonly chatSessions: ChatSessionsService,
  ) {}

  /** Best effort after the change is committed: a failure is logged, never thrown. */
  async endGymSessions(userId: string, gymId: string, reason: SessionEndReason): Promise<void> {
    try {
      const { refreshTokens, deviceTokens } = await this.repo.revokeGymSessionTokens(userId, gymId);
      this.logger.log(
        `sessions ended gym=${gymId} user=${userId} reason=${reason} refreshTokens=${refreshTokens} deviceTokens=${deviceTokens}`,
      );
    } catch (err) {
      this.logger.error(`session tokens not revoked gym=${gymId} user=${userId}`, err instanceof Error ? err.stack : String(err));
    }
    try {
      await this.chatSessions.disconnectUser(gymId, userId);
    } catch (err) {
      this.logger.error(`chat sockets not ended gym=${gymId} user=${userId}`, err instanceof Error ? err.stack : String(err));
    }
  }

  /**
   * The gym was suspended: every refresh token issued for it is revoked and every chat socket of
   * that gym is closed. Best effort, like endGymSessions.
   */
  async endAllGymSessions(gymId: string, reason: SessionEndReason): Promise<void> {
    try {
      const revoked = await this.repo.revokeAllGymRefreshTokens(gymId);
      this.logger.log(`all sessions ended gym=${gymId} reason=${reason} refreshTokens=${revoked}`);
    } catch (err) {
      this.logger.error(`refresh tokens not revoked gym=${gymId}`, err instanceof Error ? err.stack : String(err));
    }
    this.closeSockets(() => this.chatSessions.disconnectGym(gymId), `gym=${gymId}`);
  }

  /**
   * Closes the person's chat sockets at one gym without touching their refresh tokens (sign-out of
   * one device, a role change). Their clients reconnect with a current token.
   */
  disconnectChat(gymId: string, userId: string, reason: SessionEndReason): void {
    this.closeSockets(() => this.chatSessions.disconnectUser(gymId, userId), `gym=${gymId} user=${userId} reason=${reason}`);
  }

  /** Closes the person's chat sockets at every gym (all their refresh tokens were revoked). */
  disconnectChatEverywhere(userId: string, reason: SessionEndReason): void {
    this.closeSockets(() => this.chatSessions.disconnectUserEverywhere(userId), `user=${userId} reason=${reason}`);
  }

  /** A role's permissions changed at this gym: close the sockets of the staff who hold it. */
  async disconnectRoleHolders(gymId: string, roleName: string): Promise<void> {
    try {
      const userIds = await this.repo.findActiveStaffUserIdsWithRole(gymId, roleName);
      for (const userId of userIds) this.disconnectChat(gymId, userId, SessionEndReason.ROLE_CHANGED);
    } catch (err) {
      this.logger.error(`role holders not disconnected gym=${gymId} role=${roleName}`, err instanceof Error ? err.stack : String(err));
    }
  }

  private closeSockets(close: () => unknown, label: string): void {
    try {
      void Promise.resolve(close()).catch((err: unknown) =>
        this.logger.error(`chat sockets not ended ${label}`, err instanceof Error ? err.stack : String(err)),
      );
    } catch (err) {
      this.logger.error(`chat sockets not ended ${label}`, err instanceof Error ? err.stack : String(err));
    }
  }
}
