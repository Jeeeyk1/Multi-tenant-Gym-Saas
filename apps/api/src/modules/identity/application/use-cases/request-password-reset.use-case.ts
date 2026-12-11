import { Injectable, Logger } from '@nestjs/common';
import { EmailService } from '../../../../common/email/email.service';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';

@Injectable()
export class RequestPasswordResetUseCase {
  private readonly logger = new Logger(RequestPasswordResetUseCase.name);

  constructor(
    private readonly repo: IdentityRepository,
    private readonly email: EmailService,
  ) {}

  /**
   * Starts the reset in the background and returns at once. The caller always answers the same,
   * in the same time, whether or not the email has an account: waiting for the lookup, the token
   * write and the email would make known emails answer measurably slower.
   */
  execute(email: string): void {
    void this.sendResetLink(email).catch((err: unknown) => {
      this.logger.error(`Password reset request failed: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  private async sendResetLink(email: string): Promise<void> {
    const user = await this.repo.findUserByEmail(email);
    if (!user || !user.emailVerifiedAt) return;

    const resetToken = await this.repo.createPasswordResetToken(user.id);
    await this.email.sendPasswordReset({
      to: user.email,
      fullName: user.fullName,
      token: resetToken,
    });
  }
}
