import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { TooManyRequestsError } from '../../../../common/errors';
import { LoginType } from '../../../../common/enums';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';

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
 */
@Injectable()
export class LoginLockoutService {
  private readonly logger = new Logger(LoginLockoutService.name);

  constructor(private readonly rateLimiter: RateLimiterService) {}

  async run<T>(type: LoginType, email: string, attempt: () => Promise<T>): Promise<T> {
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
      if (err instanceof InvalidCredentialsError) {
        const failures = await this.rateLimiter.increment(failuresKey, FAILURE_WINDOW_SECONDS);
        if (failures >= LOGIN_FAILURE_LIMIT) {
          await this.rateLimiter.block(lockKey, LOCK_SECONDS);
          await this.rateLimiter.reset(failuresKey);
          this.logger.warn(`Sign-in locked for 15 minutes after repeated failures (type=${type}, account=${id.slice(0, 12)})`);
        }
      }
      throw err;
    }

    await this.rateLimiter.reset(failuresKey);
    return result;
  }
}

function emailHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}
