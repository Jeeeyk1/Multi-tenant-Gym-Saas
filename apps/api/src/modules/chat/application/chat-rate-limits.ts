import { Injectable } from '@nestjs/common';
import { RateLimiterService } from '../../../common/rate-limiter/rate-limiter.service';
import { TooManyRequestsError } from '../../../common/errors';
import { ChatLimitErrorCode } from '../../../common/enums';

/** Messages one person can send per minute, across every conversation and gym. */
export const MESSAGES_PER_MINUTE = 30;
/** Reactions (adding or removing) one person can make per minute. */
export const REACTIONS_PER_MINUTE = 60;
const WINDOW_SECONDS = 60;

/**
 * Per-person chat limits, checked in the use cases so REST and the socket share one counter
 * (Redis, so every API instance counts together).
 */
@Injectable()
export class ChatRateLimits {
  constructor(private readonly rateLimiter: RateLimiterService) {}

  async assertCanSend(userId: string): Promise<void> {
    if (!(await this.rateLimiter.hit(`chat:send:${userId}`, MESSAGES_PER_MINUTE, WINDOW_SECONDS))) {
      throw new TooManyRequestsError('You are sending messages too quickly. Wait a moment.', ChatLimitErrorCode.CHAT_RATE_LIMITED);
    }
  }

  async assertCanReact(userId: string): Promise<void> {
    if (!(await this.rateLimiter.hit(`chat:react:${userId}`, REACTIONS_PER_MINUTE, WINDOW_SECONDS))) {
      throw new TooManyRequestsError('You are reacting too quickly. Wait a moment.', ChatLimitErrorCode.CHAT_RATE_LIMITED);
    }
  }
}
