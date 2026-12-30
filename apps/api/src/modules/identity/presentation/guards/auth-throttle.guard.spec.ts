import { HttpException, HttpStatus } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { AuthThrottleGuard, DEFAULT_AUTH_THROTTLE_LIMIT } from './auth-throttle.guard';
import type { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import type { ClientIpService } from '../../../../common/rate-limiter/client-ip.service';

const rateLimiter = { hit: jest.fn() };
const clientIp = { resolve: jest.fn().mockReturnValue('203.0.113.7') };
const reflector = { getAllAndOverride: jest.fn() };

class AuthController {
  refresh(): void {}
}

const makeContext = (path: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ path }) }),
    getHandler: () => AuthController.prototype.refresh,
    getClass: () => AuthController,
  }) as unknown as ExecutionContext;

const context = makeContext('/api/v1/auth/refresh');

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
      'throttle:auth:AuthController.refresh:203.0.113.7',
      DEFAULT_AUTH_THROTTLE_LIMIT,
      60,
    );
  });

  it('shares one bucket between spellings of the same route', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    rateLimiter.hit.mockResolvedValue(true);

    await guard.canActivate(makeContext('/api/v1/auth/refresh'));
    await guard.canActivate(makeContext('/API/V1/AUTH/Refresh/'));
    const [first, second] = rateLimiter.hit.mock.calls.map((call: unknown[]) => call[0]);
    expect(second).toBe(first);
  });

  it('counts an IPv6 client by its /64, so a new address in the same network shares the bucket', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    rateLimiter.hit.mockResolvedValue(true);

    clientIp.resolve.mockReturnValueOnce('2001:db8:abcd:12::1').mockReturnValueOnce('2001:db8:abcd:12:ffff::2');
    await guard.canActivate(context);
    await guard.canActivate(context);
    const [first, second] = rateLimiter.hit.mock.calls.map((call: unknown[]) => call[0]);
    expect(first).toBe('throttle:auth:AuthController.refresh:2001:db8:abcd:12::/64');
    expect(second).toBe(first);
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
