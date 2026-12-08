import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import { TokenInvalidError } from '../../domain/errors/token-invalid.error';
import { IdentityRepository, RefreshTokenContext } from '../../infrastructure/persistence/identity.repository';
import type { OrgAuthUser, GymAuthUser } from '../../../../common/types/auth.types';
import { gymClaims } from '../../domain/gym-claims';

export interface RefreshTokenResult {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class RefreshTokenUseCase {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly tokens: AccessTokenService,
    private readonly config: ConfigService,
  ) {}

  async execute(rawToken: string): Promise<RefreshTokenResult> {
    const tokenHash = this.repo.hashToken(rawToken);
    const stored = await this.repo.findRefreshToken(tokenHash);
    if (!stored) throw new TokenInvalidError();

    const context = stored.deviceInfo as unknown as RefreshTokenContext;

    // Re-build the JWT payload from context
    let payload: OrgAuthUser | GymAuthUser;

    if (context.type === 'org' && context.organizationId) {
      const member = await this.repo.findOrgMember(stored.userId, context.organizationId);
      if (!member) throw new TokenInvalidError();

      payload = {
        sub: stored.userId,
        type: 'org',
        organizationId: context.organizationId,
        orgRole: member.role as OrgAuthUser['orgRole'],
      };
    } else if (context.type === 'gym' && context.gymId) {
      const [staff, member, overrides, gymCode] = await Promise.all([
        this.repo.findGymStaffWithPermissions(stored.userId, context.gymId),
        this.repo.findGymMember(stored.userId, context.gymId),
        this.repo.findGymRoleOverrides(context.gymId),
        this.repo.findGymCode(context.gymId),
      ]);
      // Same rule as login: no longer staff and not a member means no new tokens.
      const claims = gymClaims(staff, Boolean(member), overrides);
      if (!claims) throw new TokenInvalidError();
      payload = { sub: stored.userId, type: 'gym', gymId: context.gymId, gymCode: gymCode ?? undefined, ...claims };
    } else {
      throw new TokenInvalidError();
    }

    // Rotate: revoke old token, issue new pair
    await this.repo.revokeRefreshTokenById(stored.id);

    const accessToken = this.tokens.signUser(payload);
    const { raw, hash } = this.repo.generateRefreshTokenPair();
    const refreshExpiresIn = this.config.getOrThrow<string>('jwt.refreshExpiresIn');
    const expiresAt = this.parseExpiresIn(refreshExpiresIn);

    await this.repo.saveRefreshToken(stored.userId, hash, expiresAt, context);

    return { accessToken, refreshToken: raw };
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
