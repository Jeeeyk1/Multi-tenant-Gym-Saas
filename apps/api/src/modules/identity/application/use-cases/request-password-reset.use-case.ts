import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { EmailService } from '../../../../common/email/email.service';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { IdentityRepository } from '../../infrastructure/persistence/identity.repository';

/** Reset emails per address per hour. Requests over it answer the same and send nothing. */
export const PASSWORD_RESET_EMAIL_LIMIT = 3;
const PASSWORD_RESET_WINDOW_SECONDS = 60 * 60;

@Injectable()
export class RequestPasswordResetUseCase {
  private readonly logger = new Logger(RequestPasswordResetUseCase.name);

  constructor(
    private readonly repo: IdentityRepository,
    private readonly email: EmailService,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  /**
   * Starts the reset in the background and returns at once. The caller always answers the same,
   * in the same time, whether or not the email has an account: waiting for the lookup, the token
   * write and the email would make known emails answer measurably slower.
   *
   * At most PASSWORD_RESET_EMAIL_LIMIT requests per email per hour go on to the lookup, counted for
   * every email whether or not it has an account (the key is a hash of the normalised email). Over
   * the limit nothing is sent, and the caller still answers the same.
   */
  execute(email: string): void {
    void this.sendResetLink(email).catch((err: unknown) => {
      this.logger.error(`Password reset request failed: ${err instanceof Error ? err.message : String(err)}`);
    });
  }

  private async sendResetLink(email: string): Promise<void> {
    const id = emailHash(email);
    const withinLimit = await this.rateLimiter.hit(
      `password-reset:email:${id}`,
      PASSWORD_RESET_EMAIL_LIMIT,
      PASSWORD_RESET_WINDOW_SECONDS,
    );
    if (!withinLimit) {
      this.logger.warn(`Password reset requests over the hourly limit for one email (account=${id.slice(0, 12)})`);
      return;
    }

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

function emailHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}
