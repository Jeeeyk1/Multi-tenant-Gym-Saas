import { Injectable } from '@nestjs/common';
import { IdentityRepository, type RefreshTokenContext } from '../../infrastructure/persistence/identity.repository';
import { SessionRevocationService } from '../services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';

@Injectable()
export class LogoutUseCase {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly sessions: SessionRevocationService,
  ) {}

  /**
   * Revokes the refresh token and closes the person's chat sockets at that gym (a socket would
   * otherwise stay open until its access token expires). Idempotent — no error if the token is
   * unknown or already revoked.
   */
  async execute(rawToken: string): Promise<void> {
    const tokenHash = this.repo.hashToken(rawToken);
    const stored = await this.repo.findRefreshToken(tokenHash);
    await this.repo.revokeRefreshToken(tokenHash);
    if (!stored || stored.isRevoked) return;

    const context = stored.deviceInfo as RefreshTokenContext | null;
    if (context?.type === 'gym' && context.gymId) {
      this.sessions.disconnectChat(context.gymId, stored.userId, SessionEndReason.SIGNED_OUT);
    }
  }
}
