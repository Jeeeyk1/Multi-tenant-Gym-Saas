import { Injectable, Logger } from '@nestjs/common';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { ChatSessionsService } from '../../../chat/application/chat-sessions.service';
import type { SessionEndReason } from '../../../../common/enums';

/**
 * Ends a person's sessions at a gym when their access there is taken away (staff deactivated or
 * left without roles, membership suspended or removed, account deleted): their refresh tokens for
 * that gym are revoked and their open chat sockets for that gym are closed (on every API instance,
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
      const revoked = await this.repo.revokeGymRefreshTokens(userId, gymId);
      this.logger.log(`sessions ended gym=${gymId} user=${userId} reason=${reason} refreshTokens=${revoked}`);
    } catch (err) {
      this.logger.error(`refresh tokens not revoked gym=${gymId} user=${userId}`, err instanceof Error ? err.stack : String(err));
    }
    try {
      await this.chatSessions.disconnectUser(gymId, userId);
    } catch (err) {
      this.logger.error(`chat sockets not ended gym=${gymId} user=${userId}`, err instanceof Error ? err.stack : String(err));
    }
  }
}
