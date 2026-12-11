import { Injectable } from '@nestjs/common';
import { RateLimiterService } from '../../../common/rate-limiter/rate-limiter.service';
import { TooManyRequestsError } from '../../../common/errors';

/** Members one gym can register one at a time per hour. Far above a front desk's pace. */
export const REGISTRATIONS_PER_HOUR = 100;
/** Spreadsheet imports one gym can send per hour (each up to 2,000 rows). */
export const BULK_IMPORTS_PER_HOUR = 5;
/** Spreadsheet previews one gym can run per hour. */
export const BULK_VALIDATIONS_PER_HOUR = 20;
const HOUR = 60 * 60;

/**
 * Per-gym limits on the routes that answer whether an email already has an account, so they
 * can't be used to test many emails.
 */
@Injectable()
export class MemberInviteLimits {
  constructor(private readonly rateLimiter: RateLimiterService) {}

  async assertCanRegister(gymId: string): Promise<void> {
    if (!(await this.rateLimiter.hit(`members:register:${gymId}`, REGISTRATIONS_PER_HOUR, HOUR))) {
      throw new TooManyRequestsError('Too many new members in a short time. Try again later.', 'INVITE_RATE_LIMITED');
    }
  }

  async assertCanImportBulk(gymId: string): Promise<void> {
    if (!(await this.rateLimiter.hit(`members:bulk-import:${gymId}`, BULK_IMPORTS_PER_HOUR, HOUR))) {
      throw new TooManyRequestsError('Too many imports in a short time. Try again later.', 'INVITE_RATE_LIMITED');
    }
  }

  async assertCanValidateBulk(gymId: string): Promise<void> {
    if (!(await this.rateLimiter.hit(`members:bulk-validate:${gymId}`, BULK_VALIDATIONS_PER_HOUR, HOUR))) {
      throw new TooManyRequestsError('Too many spreadsheet checks in a short time. Try again later.', 'INVITE_RATE_LIMITED');
    }
  }
}
