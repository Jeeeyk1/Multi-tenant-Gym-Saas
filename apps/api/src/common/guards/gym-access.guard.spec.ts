import type { ExecutionContext } from '@nestjs/common';
import { GymAccessGuard } from './gym-access.guard';
import { ForbiddenError, UnauthorizedError } from '../errors';

/** Build a minimal ExecutionContext with the given route params + auth header. */
function ctx(params: Record<string, string>, authorization?: string): ExecutionContext {
  const req = { params, headers: authorization ? { authorization } : {} };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('GymAccessGuard', () => {
  let guard: GymAccessGuard;
  let verify: jest.Mock;
  let findUnique: jest.Mock;
  let findMember: jest.Mock;

  beforeEach(() => {
    verify = jest.fn();
    findUnique = jest.fn();
    findMember = jest.fn();
    const tokens = { verifyUser: verify } as never;
    const prisma = { gym: { findUnique }, gymMember: { findUnique: findMember } } as never;
    // wrap just runs the compute fn so the prisma lookup is exercised.
    const cache = { wrap: (_k: string, _ttl: number, fn: () => unknown) => fn() } as never;
    guard = new GymAccessGuard(tokens, prisma, cache);
  });

  const AUTH = 'Bearer token';

  it('passes through routes with no :gymId param (not gym-scoped)', async () => {
    await expect(guard.canActivate(ctx({}, AUTH))).resolves.toBe(true);
    expect(verify).not.toHaveBeenCalled();
  });

  it('passes through when there is no token (lets JwtAuthGuard 401)', async () => {
    await expect(guard.canActivate(ctx({ gymId: 'g1' }))).resolves.toBe(true);
  });

  it('passes through when the token is invalid (lets JwtAuthGuard 401)', async () => {
    verify.mockImplementation(() => {
      throw new Error('bad token');
    });
    await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).resolves.toBe(true);
  });

  it('allows a gym token whose gymId matches the route', async () => {
    verify.mockReturnValue({ type: 'gym', gymId: 'g1' });
    await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).resolves.toBe(true);
  });

  it('denies a gym token whose gymId does NOT match the route', async () => {
    verify.mockReturnValue({ type: 'gym', gymId: 'g1' });
    await expect(guard.canActivate(ctx({ gymId: 'g2' }, AUTH))).rejects.toThrow(ForbiddenError);
  });

  it('allows an org token when the gym belongs to its organization', async () => {
    verify.mockReturnValue({ type: 'org', organizationId: 'org1' });
    findUnique.mockResolvedValue({ organizationId: 'org1' });
    await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).resolves.toBe(true);
  });

  it('denies an org token when the gym belongs to a different organization', async () => {
    verify.mockReturnValue({ type: 'org', organizationId: 'org1' });
    findUnique.mockResolvedValue({ organizationId: 'org2' });
    await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).rejects.toThrow(ForbiddenError);
  });

  it('denies an org token when the gym does not exist', async () => {
    verify.mockReturnValue({ type: 'org', organizationId: 'org1' });
    findUnique.mockResolvedValue(null);
    await expect(guard.canActivate(ctx({ gymId: 'ghost' }, AUTH))).rejects.toThrow(ForbiddenError);
  });

  it('denies a system_admin payload (no platform-wide bypass)', async () => {
    verify.mockReturnValue({ type: 'system_admin' });
    await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).rejects.toThrow(ForbiddenError);
  });

  it('denies an unknown token shape rather than leaking', async () => {
    verify.mockReturnValue({ type: 'weird' });
    await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).rejects.toThrow(ForbiddenError);
  });

  describe('member-only gym tokens', () => {
    const member = { sub: 'u1', type: 'gym', gymId: 'g1', roles: ['MEMBER'], permissions: [] };

    it.each(['ACTIVE', 'EXPIRED'])('allows a %s membership', async (status) => {
      verify.mockReturnValue(member);
      findMember.mockResolvedValue({ status });
      await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).resolves.toBe(true);
      expect(findMember).toHaveBeenCalledWith({
        where: { gymId_userId: { gymId: 'g1', userId: 'u1' } },
        select: { status: true },
      });
    });

    it.each([
      ['removed', null],
      ['suspended', { status: 'SUSPENDED' }],
      ['deleted', { status: 'DELETED' }],
    ])('answers 401 SESSION_ENDED when the membership was %s', async (_label, row) => {
      verify.mockReturnValue(member);
      findMember.mockResolvedValue(row);
      const result = guard.canActivate(ctx({ gymId: 'g1' }, AUTH));
      await expect(result).rejects.toThrow(UnauthorizedError);
      await expect(result).rejects.toMatchObject({ code: 'SESSION_ENDED' });
    });

    it('keeps staff access for staff who are also members, without a membership lookup', async () => {
      verify.mockReturnValue({ ...member, roles: ['TRAINER', 'MEMBER'] });
      await expect(guard.canActivate(ctx({ gymId: 'g1' }, AUTH))).resolves.toBe(true);
      expect(findMember).not.toHaveBeenCalled();
    });

    it('checks the gym before the membership (another gym is 403, not a lookup)', async () => {
      verify.mockReturnValue(member);
      await expect(guard.canActivate(ctx({ gymId: 'g2' }, AUTH))).rejects.toThrow(ForbiddenError);
      expect(findMember).not.toHaveBeenCalled();
    });
  });
});
