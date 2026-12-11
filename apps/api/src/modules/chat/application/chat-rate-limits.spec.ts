import { ChatRateLimits, MESSAGES_PER_MINUTE, REACTIONS_PER_MINUTE } from './chat-rate-limits';
import type { RateLimiterService } from '../../../common/rate-limiter/rate-limiter.service';

describe('ChatRateLimits', () => {
  const rateLimiter = { hit: jest.fn() };
  const limits = new ChatRateLimits(rateLimiter as unknown as RateLimiterService);

  beforeEach(() => jest.clearAllMocks());

  it('counts messages per person per minute', async () => {
    rateLimiter.hit.mockResolvedValue(true);
    await limits.assertCanSend('u-1');
    expect(rateLimiter.hit).toHaveBeenCalledWith('chat:send:u-1', MESSAGES_PER_MINUTE, 60);
  });

  it('answers 429 CHAT_RATE_LIMITED over the limit', async () => {
    rateLimiter.hit.mockResolvedValue(false);
    await expect(limits.assertCanSend('u-1')).rejects.toMatchObject({ statusCode: 429, code: 'CHAT_RATE_LIMITED' });
    await expect(limits.assertCanReact('u-1')).rejects.toMatchObject({ statusCode: 429, code: 'CHAT_RATE_LIMITED' });
    expect(rateLimiter.hit).toHaveBeenCalledWith('chat:react:u-1', REACTIONS_PER_MINUTE, 60);
  });
});
