import { UploadLimits, UPLOADS_PER_DAY, UPLOADS_PER_HOUR } from './upload-limits';
import type { RateLimiterService } from '../rate-limiter/rate-limiter.service';

describe('UploadLimits', () => {
  const rateLimiter = { hit: jest.fn() };
  const limits = new UploadLimits(rateLimiter as unknown as RateLimiterService);

  beforeEach(() => jest.clearAllMocks());

  it('counts uploads per person and kind, per hour and per day', async () => {
    rateLimiter.hit.mockResolvedValue(true);
    await limits.assertCanUpload('food-photo', 'u-1');
    expect(rateLimiter.hit).toHaveBeenCalledWith('upload:food-photo:hour:u-1', UPLOADS_PER_HOUR, 3600);
    expect(rateLimiter.hit).toHaveBeenCalledWith('upload:food-photo:day:u-1', UPLOADS_PER_DAY, 86400);
  });

  it('answers 429 UPLOAD_LIMIT_REACHED over either limit', async () => {
    rateLimiter.hit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(limits.assertCanUpload('pr-photo', 'u-1')).rejects.toMatchObject({ statusCode: 429, code: 'UPLOAD_LIMIT_REACHED' });
  });
});
