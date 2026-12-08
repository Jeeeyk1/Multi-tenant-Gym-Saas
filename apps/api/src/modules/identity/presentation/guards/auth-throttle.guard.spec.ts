import { HttpException, HttpStatus } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { AuthThrottleGuard, DEFAULT_AUTH_THROTTLE_LIMIT } from './auth-throttle.guard';
import type { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import type { ClientIpService } from '../../../../common/rate-limiter/client-ip.service';

const rateLimiter = { hit: jest.fn() };
const clientIp = { resolve: jest.fn().mockReturnValue('203.0.113.7') };
const reflector = { getAllAndOverride: jest.fn() };

const context = {
  switchToHttp: () => ({ getRequest: () => ({ path: '/api/v1/auth/refresh' }) }),
  getHandler: () => undefined,
  getClass: () => undefined,
} as unknown as ExecutionContext;

describe('AuthThrottleGuard', () => {
  let guard: AuthThrottleGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new AuthThrottleGuard(
      rateLimiter as unknown as RateLimiterService,
      clientIp as unknown as ClientIpService,
      reflector as unknown as Reflector,
    );
  });

  it('counts per route and client IP with the default limit', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    rateLimiter.hit.mockResolvedValue(true);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(rateLimiter.hit).toHaveBeenCalledWith(
      'throttle:auth:/api/v1/auth/refresh:203.0.113.7',
      DEFAULT_AUTH_THROTTLE_LIMIT,
      60,
    );
  });

  it('uses the per-route limit when one is set', async () => {
    reflector.getAllAndOverride.mockReturnValue(30);
    rateLimiter.hit.mockResolvedValue(true);

    await guard.canActivate(context);
    expect(rateLimiter.hit).toHaveBeenCalledWith(expect.any(String), 30, 60);
  });

  it('rejects with 429 over the limit', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    rateLimiter.hit.mockResolvedValue(false);

    const error = await guard.canActivate(context).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });
});
