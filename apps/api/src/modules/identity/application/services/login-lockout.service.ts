import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { TooManyRequestsError } from '../../../../common/errors';
import { LoginType } from '../../../../common/enums';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { ipRateLimitSubject } from '../../../../common/rate-limiter/ip-subject';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error';
import { InvalidMfaCodeError } from '../../domain/errors/invalid-mfa-code.error';

/** Failed sign-ins for one account from one IP before that IP waits. */
export const LOGIN_FAILURE_LIMIT = 10;
/** Failed sign-ins for one account from all IPs together before the account waits. */
export const ACCOUNT_FAILURE_LIMIT = 100;
/**
 * The same cap for system admins. Lower, because the admin code step (a 6-digit code) counts here
 * too: someone holding an admin password must not get many code guesses by changing IPs.
 */
export const ADMIN_ACCOUNT_FAILURE_LIMIT = 20;
/** Sign-in attempts for one account per minute, whatever the outcome or IP. Well above what a person types. */
export const ACCOUNT_ATTEMPTS_PER_MINUTE = 30;
const FAILURE_WINDOW_SECONDS = 15 * 60;
const LOCK_SECONDS = 15 * 60;
const ATTEMPT_WINDOW_SECONDS = 60;

const TOO_MANY = 'Too many attempts, try again later.';
/** Codes on the 429s, so a client can say how long to wait: about 15 minutes for a lock, about a minute otherwise. */
export const LOGIN_LOCKED = 'LOGIN_LOCKED';
export const LOGIN_RATE_LIMITED = 'LOGIN_RATE_LIMITED';

/**
 * Per-account sign-in limits, on top of the per-IP route throttle.
 *
 * - After LOGIN_FAILURE_LIMIT failed sign-ins for one email (per login type) from one IP within
 *   15 minutes, that IP waits 15 minutes for that account. Keying on email and IP means someone
 *   who knows an owner's email can't lock the owner out from their own IP.
 * - After ACCOUNT_FAILURE_LIMIT (admins: ADMIN_ACCOUNT_FAILURE_LIMIT) failures from all IPs together,
 *   the account itself waits, which
 *   caps a spray from many IPs.
 * - At most ACCOUNT_ATTEMPTS_PER_MINUTE attempts per account per minute, whatever the outcome.
 *
 * Every attempt is counted as a failure **before** it runs (and given back if it turns out not
 * to be one), so a burst of parallel requests can't all pass the check before any is counted.
 * While locked, every attempt gets a 429, even with the right password. Every email is treated
 * the same whether or not an account exists, so the limits reveal nothing.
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
    clientIp: string,
    attempt: () => Promise<T>,
    options: { clearOnSuccess?: boolean } = {},
  ): Promise<T> {
    const id = emailHash(email);
    const accountLimit = type === LoginType.ADMIN ? ADMIN_ACCOUNT_FAILURE_LIMIT : ACCOUNT_FAILURE_LIMIT;
    const account = `login-lockout:${type}:${id}`;
    // An IPv6 client counts by its /64, so rotating addresses inside one network doesn't reset the count.
    const fromIp = `${account}:ip:${ipRateLimitSubject(clientIp)}`;
    const keys = {
      attempts: `login-rate:${type}:${id}`,
      ipFailures: `${fromIp}:failures`,
      ipLock: `${fromIp}:locked`,
      accountFailures: `${account}:failures`,
      accountLock: `${account}:locked`,
    };

    if ((await this.rateLimiter.isBlocked(keys.ipLock)) || (await this.rateLimiter.isBlocked(keys.accountLock))) {
      throw new TooManyRequestsError(TOO_MANY, LOGIN_LOCKED);
    }
    if (!(await this.rateLimiter.hit(keys.attempts, ACCOUNT_ATTEMPTS_PER_MINUTE, ATTEMPT_WINDOW_SECONDS))) {
      throw new TooManyRequestsError(TOO_MANY, LOGIN_RATE_LIMITED);
    }

    // Reserve this attempt as a failure up front (atomic INCR), then decide.
    const ipFailures = await this.rateLimiter.increment(keys.ipFailures, FAILURE_WINDOW_SECONDS);
    const accountFailures = await this.rateLimiter.increment(keys.accountFailures, FAILURE_WINDOW_SECONDS);
    const giveBack = async () => {
      await this.rateLimiter.undo(keys.ipFailures);
      await this.rateLimiter.undo(keys.accountFailures);
    };
    if (ipFailures > LOGIN_FAILURE_LIMIT || accountFailures > accountLimit) {
      await giveBack();
      throw new TooManyRequestsError(TOO_MANY, LOGIN_LOCKED);
    }

    let result: T;
    try {
      result = await attempt();
    } catch (err) {
      if (err instanceof InvalidCredentialsError || err instanceof InvalidMfaCodeError) {
        if (ipFailures >= LOGIN_FAILURE_LIMIT) {
          await this.lock(keys.ipLock, keys.ipFailures);
          this.logger.warn(`Sign-in locked for one IP after repeated failures (type=${type}, account=${id.slice(0, 12)})`);
        }
        if (accountFailures >= accountLimit) {
          await this.lock(keys.accountLock, keys.accountFailures);
          this.logger.warn(`Sign-in locked for every IP after repeated failures (type=${type}, account=${id.slice(0, 12)})`);
        }
      } else {
        await giveBack();
      }
      throw err;
    }

    if (options.clearOnSuccess === false) {
      await giveBack();
    } else {
      await this.rateLimiter.reset(keys.ipFailures);
      await this.rateLimiter.undo(keys.accountFailures);
    }
    return result;
  }

  private async lock(lockKey: string, failuresKey: string): Promise<void> {
    await this.rateLimiter.block(lockKey, LOCK_SECONDS);
    await this.rateLimiter.reset(failuresKey);
  }
}

function emailHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}
