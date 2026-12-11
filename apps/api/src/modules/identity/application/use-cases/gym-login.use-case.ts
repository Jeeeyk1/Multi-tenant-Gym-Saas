import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessTokenService } from '../../../../common/auth/access-token.service';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { LoginLockoutService } from '../services/login-lockout.service';
import { LoginType, MemberStatus } from '../../../../common/enums';
import type { GymAuthUser } from '../../../../common/types/auth.types';
import { gymClaims, memberHasAccess } from '../../domain/gym-claims';
import { MembershipSuspendedError } from '../../domain/errors/membership-suspended.error';
import { GymCodeNotFoundError } from '../../domain/errors/gym-code-not-found.error';
import { passwordMatches } from '../../domain/password-check';

export interface GymLoginResult {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; fullName: string };
}

@Injectable()
export class GymLoginUseCase {
  constructor(
    private readonly repo: IdentityRepository,
    private readonly tokens: AccessTokenService,
    private readonly config: ConfigService,
    private readonly lockout: LoginLockoutService,
  ) {}

  async execute(
    gymCode: string,
    email: string,
    password: string,
    clientIp: string,
  ): Promise<GymLoginResult> {
    return this.lockout.run(LoginType.GYM, email, clientIp, () => this.attempt(gymCode, email, password));
  }

  private async attempt(gymCode: string, email: string, password: string): Promise<GymLoginResult> {
    const gym = await this.repo.findGymByCode(gymCode);
    if (!gym) throw new GymCodeNotFoundError();

    // bcrypt runs whether or not the account exists, so timing doesn't reveal which emails do.
    const user = await this.repo.findUserByEmail(email);
    const canSignIn = Boolean(user?.isActive && user.emailVerifiedAt);
    const passwordValid = await passwordMatches(password, canSignIn ? user?.passwordHash : null);
    if (!user || !passwordValid) throw new InvalidCredentialsError();

    // Staff, a member, or both (e.g. a trainer who also trains here). Active staff sign in as staff
    // even when their own membership is suspended; they just don't get the member role.
    const [staff, member, overrides] = await Promise.all([
      this.repo.findGymStaffWithPermissions(user.id, gym.id),
      this.repo.findGymMember(user.id, gym.id),
      this.repo.findGymRoleOverrides(gym.id),
    ]);
    const claims = gymClaims(staff, memberHasAccess(member), overrides);
    if (!claims) {
      // The password was right, so saying why is safe and lets the app show a clear message.
      if (member?.status === MemberStatus.SUSPENDED) throw new MembershipSuspendedError();
      throw new InvalidCredentialsError();
    }

    const payload: GymAuthUser = { sub: user.id, type: 'gym', gymId: gym.id, gymCode: gym.code, ...claims };

    const accessToken = this.tokens.signUser(payload);

    const { raw, hash } = this.repo.generateRefreshTokenPair();
    const refreshExpiresIn = this.config.getOrThrow<string>('jwt.refreshExpiresIn');
    const expiresAt = this.parseExpiresIn(refreshExpiresIn);

    await this.repo.saveRefreshToken(user.id, hash, expiresAt, {
      type: 'gym',
      gymId: gym.id,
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
