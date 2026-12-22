import { Injectable, Logger } from '@nestjs/common';
import { EmailService } from '../../../../common/email/email.service';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { AdminErrorCode } from '../../../../common/enums';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';

@Injectable()
export class ResendInviteUseCase {
  private readonly logger = new Logger(ResendInviteUseCase.name);

  constructor(
    private readonly repo: AdminRepository,
    private readonly email: EmailService,
  ) {}

  /** Replaces the owner's activation link and emails the new one. The link is never returned. */
  async execute(gymId: string): Promise<{ email: string; emailSent: boolean }> {
    const owner = await this.repo.findGymOwnerByGymId(gymId);
    if (!owner) throw new NotFoundError('Gym or gym owner not found', AdminErrorCode.GYM_NOT_FOUND);

    if (owner.emailVerifiedAt) {
      throw new ConflictError(
        'This account has already been activated',
        'ACCOUNT_ALREADY_ACTIVATED',
      );
    }

    const inviteToken = await this.repo.resendInviteForGymOwner(owner.id);

    const emailSent = await this.email.sendOwnerInvite({
      to: owner.email,
      fullName: owner.fullName,
      gymName: owner.gymName,
      gymCode: owner.gymCode,
      token: inviteToken,
    });

    if (!emailSent) this.logger.warn(`owner invite email not resent gym=${gymId}`);

    return { email: owner.email, emailSent };
  }
}
