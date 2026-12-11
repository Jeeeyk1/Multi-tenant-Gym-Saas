import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { TokenInvalidError } from '../../domain/errors/token-invalid.error';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';
import { EmailService } from '../../../../common/email/email.service';
import { LoginType, UserTokenType } from '../../../../common/enums';

const BCRYPT_ROUNDS = 12;

/** Where the web app should send the person to sign in. Null for member invites (members use the app). */
export interface ActivateAccountResult {
  signIn: { type: LoginType.GYM | LoginType.ORG; code: string } | null;
}

@Injectable()
export class ActivateAccountUseCase {
  private readonly logger = new Logger(ActivateAccountUseCase.name);

  constructor(
    private readonly repo: IdentityRepository,
    private readonly email: EmailService,
  ) {}

  async execute(token: string, password: string): Promise<ActivateAccountResult> {
    const inviteToken = await this.repo.findInviteToken(token);
    if (!inviteToken) throw new TokenInvalidError();

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    // Conditional: a link used by a parallel request in the meantime is refused here.
    const activated = await this.repo.activateAccount(inviteToken.userId, passwordHash, inviteToken.id);
    if (!activated) throw new TokenInvalidError();

    if (inviteToken.type === UserTokenType.MEMBER_INVITE) {
      void this.sendMemberWelcomeEmail(inviteToken.userId);
      return { signIn: null };
    }

    void this.sendStaffWelcomeEmail(inviteToken.userId);
    return { signIn: await this.findSignIn(inviteToken.userId) };
  }

  private async findSignIn(userId: string): Promise<ActivateAccountResult['signIn']> {
    const target = await this.repo.findWebSignInTarget(userId);
    const gymCode = target?.gymStaff[0]?.gym.code;
    if (gymCode) return { type: LoginType.GYM, code: gymCode };
    const orgSlug = target?.organizationMembers[0]?.organization.slug;
    if (orgSlug) return { type: LoginType.ORG, code: orgSlug };
    return null;
  }

  private async sendStaffWelcomeEmail(userId: string): Promise<void> {
    try {
      const user = await this.repo.findUserWithFirstGymStaff(userId);
      const gym = user?.gymStaff[0]?.gym;
      if (!user || !gym) return;
      await this.email.sendWelcome({
        to: user.email,
        fullName: user.fullName,
        gymName: gym.name,
        gymCode: gym.code,
      });
    } catch (err) {
      this.logger.error(`Failed to send staff welcome email for user ${userId}: ${(err as Error).message}`);
    }
  }

  private async sendMemberWelcomeEmail(userId: string): Promise<void> {
    try {
      const user = await this.repo.findUserWithFirstGymMember(userId);
      const gym = user?.gymMembers[0]?.gym;
      if (!user || !gym) return;
      await this.email.sendMemberWelcome({
        to: user.email,
        fullName: user.fullName,
        gymName: gym.name,
        gymCode: gym.code,
        gymLogoUrl: gym.profile?.logoUrl,
        gymAccent: gym.profile?.primaryColor,
      });
    } catch (err) {
      this.logger.error(`Failed to send member welcome email for user ${userId}: ${(err as Error).message}`);
    }
  }
}
