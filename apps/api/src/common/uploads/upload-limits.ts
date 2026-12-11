import { Injectable } from '@nestjs/common';
import { RateLimiterService } from '../rate-limiter/rate-limiter.service';
import { TooManyRequestsError } from '../errors';

/** Photo uploads one person can make per hour and per day, per kind. Far above real use (a few meals or PRs a day). */
export const UPLOADS_PER_HOUR = 30;
export const UPLOADS_PER_DAY = 100;

export type UploadKind = 'food-photo' | 'pr-photo';

/**
 * Per-person upload quota, so nobody can fill our image storage. Counted in Redis per kind, so every API
 * instance counts together. Call before the upload is stored.
 */
@Injectable()
export class UploadLimits {
  constructor(private readonly rateLimiter: RateLimiterService) {}

  async assertCanUpload(kind: UploadKind, userId: string): Promise<void> {
    const [hour, day] = await Promise.all([
      this.rateLimiter.hit(`upload:${kind}:hour:${userId}`, UPLOADS_PER_HOUR, 60 * 60),
      this.rateLimiter.hit(`upload:${kind}:day:${userId}`, UPLOADS_PER_DAY, 24 * 60 * 60),
    ]);
    if (!hour || !day) {
      throw new TooManyRequestsError('Too many photo uploads. Try again later.', 'UPLOAD_LIMIT_REACHED');
    }
  }
}
