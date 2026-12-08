import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { TooManyRequestsError } from '../../../../common/errors';
import { LoginType } from '../../../../common/enums';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';

export const LOGIN_FAILURE_LIMIT = 10;
const FAILURE_WINDOW_SECONDS = 15 * 60;
const LOCK_SECONDS = 15 * 60;

/**
 * Per-account sign-in lockout, independent of the caller's IP.
 *
 * After LOGIN_FAILURE_LIMIT failed sign-ins for one email (per login type) within
 * 15 minutes, further attempts for that email get a 429 for 15 minutes, even with the
 * right password. A successful sign-in clears the failure count. Every email is
 * treated the same whether or not an account exists, so the lockout reveals nothing.
 *
 * Redis keys hold a hash of the normalised email, never the email itself.
 *
 * A wrong authenticator or backup code counts as a failure too. The admin password step runs with
 * `clearOnSuccess: false`, so a correct password alone doesn't reset the count: only a completed
 * sign-in (password and code) does. Otherwise the password could be re-entered to get more code tries.
 */
@Injectable()
export class LoginLockoutService {
  private readonly logger = new Logger(LoginLockoutService.name);

  constructor(private readonly rateLimiter: RateLimiterService) {}

  async run<T>(
    type: LoginType,
    email: string,
    attempt: () => Promise<T>,
    options: { clearOnSuccess?: boolean } = {},
  ): Promise<T> {
    const id = emailHash(email);
    const failuresKey = `login-lockout:${type}:${id}:failures`;
    const lockKey = `login-lockout:${type}:${id}:locked`;

    if (await this.rateLimiter.isBlocked(lockKey)) {
      throw new TooManyRequestsError('Too many attempts, try again later.');
    }

    let result: T;
    try {
      result = await attempt();
    } catch (err) {
      if (err instanceof InvalidCredentialsError || err instanceof InvalidMfaCodeError) {
        const failures = await this.rateLimiter.increment(failuresKey, FAILURE_WINDOW_SECONDS);
        if (failures >= LOGIN_FAILURE_LIMIT) {
          await this.rateLimiter.block(lockKey, LOCK_SECONDS);
          await this.rateLimiter.reset(failuresKey);
          this.logger.warn(`Sign-in locked for 15 minutes after repeated failures (type=${type}, account=${id.slice(0, 12)})`);
        }
      }
      throw err;
    }

    if (options.clearOnSuccess !== false) await this.rateLimiter.reset(failuresKey);
    return result;
  }
}

function emailHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}
