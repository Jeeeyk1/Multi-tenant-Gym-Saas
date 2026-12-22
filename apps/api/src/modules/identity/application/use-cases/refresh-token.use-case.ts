import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import { TokenInvalidError } from '../../domain/errors/token-invalid.error';
import { TokenSupersededError } from '../../domain/errors/token-superseded.error';
import { IdentityRepository, RefreshTokenContext } from '../../infrastructure/persistence/identity.repository';
import type { OrgAuthUser, GymAuthUser } from '../../../../common/types/auth.types';
import { gymClaims, memberHasAccess } from '../../domain/gym-claims';
import { refreshExpiry, sessionEndsAt } from '../../domain/session-lifetime';
import { SessionRevocationService } from '../services/session-revocation.service';
import { SessionEndReason } from '../../../../common/enums';

export interface RefreshTokenResult {
  accessToken: string;
  refreshToken: string;
}

/**
 * A rotated token presented again within this window is most likely the same client refreshing
 * twice at once (e.g. parallel requests on app start). It is refused with TOKEN_SUPERSEDED, so the
 * client can retry with the newer token, and the user's other sessions are left alone. Later than
 * this, it means the token was copied.
 */
export const REFRESH_REUSE_GRACE_MS = 30_000;

interface StoredRefreshToken {
  id: string;
  userId: string;
  deviceInfo: unknown;
  isRevoked: boolean;
  replacedAt: Date | null;
  expiresAt: Date;
}

/**
 * Rotates a refresh token: the presented one is revoked and a new pair is issued, atomically.
 * The access the new token carries is re-read from the database (staff active, membership not
 * suspended, user active), so a change takes effect at the next refresh at the latest.
 */
@Injectable()
export class RefreshTokenUseCase {
  private readonly logger = new Logger(RefreshTokenUseCase.name);

  constructor(
    private readonly repo: IdentityRepository,
    private readonly tokens: AccessTokenService,
    private readonly config: ConfigService,
    private readonly sessions: SessionRevocationService,
  ) {}

  async execute(rawToken: string): Promise<RefreshTokenResult> {
    const stored = await this.repo.findRefreshToken(this.repo.hashToken(rawToken));
    if (!stored || stored.expiresAt.getTime() <= Date.now()) throw new TokenInvalidError();
    if (stored.isRevoked) {
      if (await this.handleRevokedToken(stored)) throw new TokenSupersededError();
      throw new TokenInvalidError();
    }

    const storedContext = stored.deviceInfo as unknown as RefreshTokenContext;
    // Tokens issued before sessions carried a start time start their 30 days now.
    const startedAt = parseDate(storedContext.sessionStartedAt) ?? new Date();
    if (Date.now() >= sessionEndsAt(startedAt).getTime()) {
      await this.repo.revokeRefreshTokenById(stored.id);
      throw new TokenInvalidError();
    }
    const context: RefreshTokenContext = { ...storedContext, sessionStartedAt: startedAt.toISOString() };

    const payload = await this.currentPayload(stored.userId, context);
    if (!payload) {
      // Access was taken away since sign-in: this token is done too.
      await this.repo.revokeRefreshTokenById(stored.id);
      throw new TokenInvalidError();
    }

    const { raw, hash } = this.repo.generateRefreshTokenPair();
    const expiresAt = refreshExpiry(this.parseExpiresIn(this.config.getOrThrow<string>('jwt.refreshExpiresIn')), startedAt);
    const rotated = await this.repo.rotateRefreshToken(stored.id, {
      userId: stored.userId,
      tokenHash: hash,
      expiresAt,
      context,
    });
    // Another request rotated the same token a moment ago (a race, not a copy).
    if (!rotated) throw new TokenSupersededError();

    return { accessToken: this.tokens.signUser(payload), refreshToken: raw };
  }

  /**
   * A rotated token used again after the grace window means two parties hold it, so every
   * refresh token of that user is revoked (the copy and the legitimate one: they sign in again).
   * Tokens revoked by sign-out, a password reset or a deactivation are simply refused.
   * Returns true when the token was rotated inside the grace window (the same client racing itself).
   */
  private async handleRevokedToken(stored: StoredRefreshToken): Promise<boolean> {
    if (!stored.replacedAt) return false;
    if (Date.now() - stored.replacedAt.getTime() <= REFRESH_REUSE_GRACE_MS) {
      this.logger.debug(`refresh token used twice within the grace window user=${stored.userId}`);
      return true;
    }
    const revoked = await this.repo.revokeAllRefreshTokens(stored.userId);
    this.logger.warn(`refresh token reuse detected user=${stored.userId}; revoked ${revoked} active refresh tokens`);
    this.sessions.disconnectChatEverywhere(stored.userId, SessionEndReason.SESSIONS_REVOKED);
    return false;
  }

  /** The access token payload for the user's current state, or null when they no longer have access. */
  private async currentPayload(
    userId: string,
    context: RefreshTokenContext,
  ): Promise<OrgAuthUser | GymAuthUser | null> {
    if (!(await this.repo.isUserActive(userId))) return null;

    if (context.type === 'org' && context.organizationId) {
      const [member, orgActive] = await Promise.all([
        this.repo.findOrgMember(userId, context.organizationId),
        this.repo.isOrganizationActive(context.organizationId),
      ]);
      // A suspended organisation gets no new access token, like at sign-in.
      if (!member || !orgActive) return null;
      return {
        sub: userId,
        type: 'org',
        organizationId: context.organizationId,
        orgRole: member.role as OrgAuthUser['orgRole'],
      };
    }

    if (context.type === 'gym' && context.gymId) {
      const [staff, member, overrides, gymCode] = await Promise.all([
        this.repo.findGymStaffWithPermissions(userId, context.gymId),
        this.repo.findGymMember(userId, context.gymId),
        this.repo.findGymRoleOverrides(context.gymId),
        this.repo.findActiveGymCode(context.gymId),
      ]);
      // Same rules as login: a suspended gym, inactive staff and a suspended or removed membership give no access.
      if (!gymCode) return null;
      const claims = gymClaims(staff, memberHasAccess(member), overrides);
      if (!claims) return null;
      return { sub: userId, type: 'gym', gymId: context.gymId, gymCode, ...claims };
    }

    return null;
  }

  private parseExpiresIn(expiresIn: string): Date {
    const unit = expiresIn.slice(-1);
    const value = parseInt(expiresIn.slice(0, -1), 10);
    const ms =
      unit === 'd' ? value * 86400000
      : unit === 'h' ? value * 3600000
      : unit === 'm' ? value * 60000
      : value * 1000;
    return new Date(Date.now() + ms);
  }
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
