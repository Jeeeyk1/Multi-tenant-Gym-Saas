import { SubscriptionStatusGuard } from './subscription-status.guard';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { CacheService } from '../../../common/cache/cache.service';
import { SubscriptionStatus } from '../../../common/enums';

function makeContext(authorization?: string, params: Record<string, string> = {}): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ headers: { authorization }, params }) }),
  } as unknown as ExecutionContext;
}

/** A chat socket event: the user was verified when the socket connected. */
function makeSocketContext(user?: object): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    getType: () => 'ws',
    switchToWs: () => ({ getClient: () => ({ data: { user } }) }),
  } as unknown as ExecutionContext;
}

describe('SubscriptionStatusGuard', () => {
  let reflector: jest.Mocked<Reflector>;
  let jwt: { verify: jest.Mock };
  let cache: jest.Mocked<CacheService>;
  let guard: SubscriptionStatusGuard;

  const prisma = {} as unknown as PrismaService;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) } as unknown as jest.Mocked<Reflector>;
    jwt = { verify: jest.fn() };
    cache = { wrap: jest.fn() } as unknown as jest.Mocked<CacheService>;
    guard = new SubscriptionStatusGuard(reflector, { verifyUser: jwt.verify } as never, prisma, cache);
  });

  it('allows @AllowInactiveSubscription routes without decoding a token', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    await expect(guard.canActivate(makeContext('Bearer x'))).resolves.toBe(true);
    expect(jwt.verify).not.toHaveBeenCalled();
  });

  it('allows requests with no token (auth guard will handle it)', async () => {
    await expect(guard.canActivate(makeContext(undefined))).resolves.toBe(true);
  });

  it('lets org tokens through on routes without a gym (billing, creating a gym)', async () => {
    jwt.verify.mockReturnValue({ type: 'org', organizationId: 'o1' } as never);
    await expect(guard.canActivate(makeContext('Bearer t'))).resolves.toBe(true);
    expect(cache.wrap).not.toHaveBeenCalled();
  });

  it("checks the subscription of the URL's gym for org tokens on gym routes", async () => {
    jwt.verify.mockReturnValue({ type: 'org', organizationId: 'o1' } as never);
    cache.wrap.mockResolvedValue(SubscriptionStatus.SUSPENDED as never);
    await expect(guard.canActivate(makeContext('Bearer t', { gymId: 'gym-9' }))).rejects.toMatchObject({ statusCode: 402 });
    expect(cache.wrap).toHaveBeenCalledWith('sub:status:gym-9', expect.any(Number), expect.any(Function));
  });

  it('allows org tokens on the gym routes of an active subscription', async () => {
    jwt.verify.mockReturnValue({ type: 'org', organizationId: 'o1' } as never);
    cache.wrap.mockResolvedValue(SubscriptionStatus.ACTIVE as never);
    await expect(guard.canActivate(makeContext('Bearer t', { gymId: 'gym-9' }))).resolves.toBe(true);
  });

  it('allows an ACTIVE gym', async () => {
    jwt.verify.mockReturnValue({ type: 'gym', gymId: 'gym-1' } as never);
    cache.wrap.mockResolvedValue(SubscriptionStatus.ACTIVE as never);
    await expect(guard.canActivate(makeContext('Bearer t'))).resolves.toBe(true);
  });

  it('allows a PAST_DUE gym (grace window)', async () => {
    jwt.verify.mockReturnValue({ type: 'gym', gymId: 'gym-1' } as never);
    cache.wrap.mockResolvedValue(SubscriptionStatus.PAST_DUE as never);
    await expect(guard.canActivate(makeContext('Bearer t'))).resolves.toBe(true);
  });

  it('blocks a PENDING_PAYMENT gym with 402', async () => {
    jwt.verify.mockReturnValue({ type: 'gym', gymId: 'gym-1' } as never);
    cache.wrap.mockResolvedValue(SubscriptionStatus.PENDING_PAYMENT as never);
    await expect(guard.canActivate(makeContext('Bearer t'))).rejects.toMatchObject({
      statusCode: 402,
      code: 'SUBSCRIPTION_INACTIVE',
    });
  });

  it('allows a gym with no subscription (legacy / pre-billing)', async () => {
    jwt.verify.mockReturnValue({ type: 'gym', gymId: 'gym-1' } as never);
    cache.wrap.mockResolvedValue('NONE' as never);
    await expect(guard.canActivate(makeContext('Bearer t'))).resolves.toBe(true);
  });

  it('blocks a chat socket event for a SUSPENDED gym with 402', async () => {
    cache.wrap.mockResolvedValue(SubscriptionStatus.SUSPENDED as never);
    await expect(guard.canActivate(makeSocketContext({ type: 'gym', gymId: 'gym-1' }))).rejects.toMatchObject({
      statusCode: 402,
    });
    expect(jwt.verify).not.toHaveBeenCalled();
  });

  it('allows a chat socket event for an ACTIVE gym', async () => {
    cache.wrap.mockResolvedValue(SubscriptionStatus.ACTIVE as never);
    await expect(guard.canActivate(makeSocketContext({ type: 'gym', gymId: 'gym-1' }))).resolves.toBe(true);
  });
});
