import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { LoginLockoutService } from '../services/login-lockout.service';
import { LoginType } from '../../../../common/enums';
import type { OrgAuthUser } from '../../../../common/types/auth.types';
import { passwordMatches } from '../../domain/password-check';

export interface OrgLoginResult {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; fullName: string };
}

@Injectable()
export class OrgLoginUseCase {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly tokens: AccessTokenService,
    private readonly config: ConfigService,
    private readonly lockout: LoginLockoutService,
  ) {}

  async execute(
    orgSlug: string,
    email: string,
    password: string,
    clientIp: string,
  ): Promise<OrgLoginResult> {
    return this.lockout.run(LoginType.ORG, email, clientIp, () => this.attempt(orgSlug, email, password));
  }

  private async attempt(orgSlug: string, email: string, password: string): Promise<OrgLoginResult> {
    // bcrypt runs on every path (unknown organisation, unknown email, not a member), so timing
    // doesn't reveal which emails have accounts or belong to the organisation.
    const org = await this.repo.findOrgBySlug(orgSlug);
    const user = await this.repo.findUserByEmail(email);
    const canSignIn = Boolean(user?.isActive && user.emailVerifiedAt);
    const passwordValid = await passwordMatches(password, canSignIn ? user?.passwordHash : null);
    if (!org || !user || !passwordValid) throw new InvalidCredentialsError();

    const member = await this.repo.findOrgMember(user.id, org.id);
    if (!member) throw new InvalidCredentialsError();

    const payload: OrgAuthUser = {
      sub: user.id,
      type: 'org',
      organizationId: org.id,
      orgRole: member.role as OrgAuthUser['orgRole'],
    };

    const accessToken = this.tokens.signUser(payload);

    const { raw, hash } = this.repo.generateRefreshTokenPair();
    const refreshExpiresIn = this.config.getOrThrow<string>('jwt.refreshExpiresIn');
    const expiresAt = this.parseExpiresIn(refreshExpiresIn);

    await this.repo.saveRefreshToken(user.id, hash, expiresAt, {
      type: 'org',
      organizationId: org.id,
      sessionStartedAt: new Date().toISOString(),
    });

    return {
      accessToken,
      refreshToken: raw,
      user: { id: user.id, email: user.email, fullName: user.fullName },
    };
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
