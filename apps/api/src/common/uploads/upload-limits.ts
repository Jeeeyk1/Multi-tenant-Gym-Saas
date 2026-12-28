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

/**
 * Multer limits for a route that takes one file. The non-file parts are bounded too (count and size), so a
 * request can't make the server buffer many or large text fields. A few fields are allowed: clients and proxies
 * may add their own.
 */
export function singleFileLimits(fileSize: number) {
  return { fileSize, files: 1, fields: 10, fieldSize: 16 * 1024, parts: 12 };
}
