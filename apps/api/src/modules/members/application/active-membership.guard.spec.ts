import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ActiveMembershipGuard, REQUIRE_ACTIVE_MEMBERSHIP, type RequireActiveMembershipOptions } from './active-membership.guard';
import { RequireActiveMembership } from './require-active-membership.decorator';
import { ForbiddenError, UnauthorizedError } from '../../../common/errors';
import { MEMBER_ROLE, MemberStatus, Permission } from '../../../common/enums';

const handler = () => undefined;

function httpCtx(user: unknown, params: Record<string, string> = { gymId: 'g1' }): ExecutionContext {
  const req = { params, user };
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => Object,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function wsCtx(user: unknown): ExecutionContext {
  return {
    getType: () => 'ws',
    getHandler: () => handler,
    getClass: () => Object,
    switchToWs: () => ({ getClient: () => ({ data: { user } }) }),
  } as unknown as ExecutionContext;
}

const memberToken = (sub = 'u-member') => ({
  sub,
  type: 'gym',
  gymId: 'g1',
  roles: [MEMBER_ROLE],
  permissions: ['checkins.self'],
});
const staffToken = (permissions: string[] = [], roles = ['STAFF']) => ({
  sub: 'u-staff',
  type: 'gym',
  gymId: 'g1',
  roles,
  permissions,
});
const orgToken = { sub: 'u-owner', type: 'org', organizationId: 'o1', orgRole: 'OWNER' };

const DAY_MS = 86_400_000;
/** A DATE value (UTC midnight) `days` from Manila's today. */
function manilaDate(days: number): Date {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  return new Date(new Date(`${today}T00:00:00Z`).getTime() + days * DAY_MS);
}
const membership = (status: string, expiryDate: Date, userId = 'u-member') => ({
  userId,
  status,
  expiryDate,
  gym: { timezone: 'Asia/Manila' },
});

describe('ActiveMembershipGuard', () => {
  let guard: ActiveMembershipGuard;
  let findFirst: jest.Mock;
  let options: RequireActiveMembershipOptions | undefined;

  beforeEach(() => {
    options = {};
    findFirst = jest.fn().mockResolvedValue(membership(MemberStatus.ACTIVE, manilaDate(10)));
    const reflector = { getAllAndOverride: jest.fn(() => options) } as unknown as Reflector;
    guard = new ActiveMembershipGuard(reflector, { gymMember: { findFirst } } as never);
  });

  describe("the caller's own membership (routes without :memberId)", () => {
    it("looks it up at the token's gym", async () => {
      await guard.canActivate(httpCtx(memberToken()));
      expect(findFirst).toHaveBeenCalledWith({
        where: { gymId: 'g1', userId: 'u-member' },
        select: { userId: true, status: true, expiryDate: true, gym: { select: { timezone: true } } },
      });
    });

    it('allows an ACTIVE membership, including one ending today', async () => {
      await expect(guard.canActivate(httpCtx(memberToken()))).resolves.toBe(true);
      findFirst.mockResolvedValue(membership(MemberStatus.ACTIVE, manilaDate(0)));
      await expect(guard.canActivate(httpCtx(memberToken()))).resolves.toBe(true);
    });

    it('refuses a stored EXPIRED membership with 403 MEMBERSHIP_NOT_ACTIVE', async () => {
      findFirst.mockResolvedValue(membership(MemberStatus.EXPIRED, manilaDate(-3)));
      const err = await guard.canActivate(httpCtx(memberToken())).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ForbiddenError);
      expect(err).toMatchObject({ statusCode: 403, code: 'MEMBERSHIP_NOT_ACTIVE' });
      expect((err as Error).message).toMatch(/expired/);
    });

    it("refuses an ACTIVE row whose expiry date has passed in the gym's timezone", async () => {
      findFirst.mockResolvedValue(membership(MemberStatus.ACTIVE, manilaDate(-1)));
      await expect(guard.canActivate(httpCtx(memberToken()))).rejects.toMatchObject({ code: 'MEMBERSHIP_NOT_ACTIVE' });
    });

    it('refuses a suspended or deleted membership', async () => {
      for (const status of [MemberStatus.SUSPENDED, MemberStatus.DELETED]) {
        findFirst.mockResolvedValue(membership(status, manilaDate(10)));
        await expect(guard.canActivate(httpCtx(memberToken()))).rejects.toMatchObject({ code: 'MEMBERSHIP_NOT_ACTIVE' });
      }
    });

    it('refuses a member-only token with no membership left (deleted account)', async () => {
      findFirst.mockResolvedValue(null);
      await expect(guard.canActivate(httpCtx(memberToken()))).rejects.toMatchObject({ code: 'MEMBERSHIP_NOT_ACTIVE' });
    });

    it('lets staff with no membership here through', async () => {
      findFirst.mockResolvedValue(null);
      await expect(guard.canActivate(httpCtx(staffToken()))).resolves.toBe(true);
    });

    it("refuses staff whose own membership here expired (their member side)", async () => {
      findFirst.mockResolvedValue(membership(MemberStatus.EXPIRED, manilaDate(-3), 'u-staff'));
      await expect(guard.canActivate(httpCtx(staffToken([], ['STAFF', MEMBER_ROLE])))).rejects.toMatchObject({
        code: 'MEMBERSHIP_NOT_ACTIVE',
      });
    });

    it("skips the check for staff holding the route's staff permission", async () => {
      options = { staffPermission: Permission.CHAT_MANAGE };
      findFirst.mockResolvedValue(membership(MemberStatus.EXPIRED, manilaDate(-3), 'u-staff'));
      await expect(
        guard.canActivate(httpCtx(staffToken([Permission.CHAT_MANAGE], ['STAFF', MEMBER_ROLE]))),
      ).resolves.toBe(true);
      expect(findFirst).not.toHaveBeenCalled();

      // A member without that permission is still checked.
      await expect(guard.canActivate(httpCtx(memberToken()))).rejects.toMatchObject({ code: 'MEMBERSHIP_NOT_ACTIVE' });
    });

    it('lets org tokens through without a lookup', async () => {
      await expect(guard.canActivate(httpCtx(orgToken))).resolves.toBe(true);
      expect(findFirst).not.toHaveBeenCalled();
    });

    it('refuses a token type that is neither gym nor org', async () => {
      const adminLike = { sub: 'u-admin', type: 'system_admin' };
      await expect(guard.canActivate(httpCtx(adminLike as never))).rejects.toBeInstanceOf(UnauthorizedError);
      expect(findFirst).not.toHaveBeenCalled();
    });

    it('fails closed when no user is on the request', async () => {
      await expect(guard.canActivate(httpCtx(undefined))).rejects.toBeInstanceOf(UnauthorizedError);
    });
  });

  describe('routes with :memberId', () => {
    const params = { gymId: 'g1', memberId: 'm1' };

    it("checks that member, scoped to the token's gym", async () => {
      await guard.canActivate(httpCtx(memberToken(), params));
      expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'm1', gymId: 'g1' } }));
    });

    it("refuses the member's own expired record", async () => {
      findFirst.mockResolvedValue(membership(MemberStatus.EXPIRED, manilaDate(-3)));
      await expect(guard.canActivate(httpCtx(memberToken(), params))).rejects.toMatchObject({
        code: 'MEMBERSHIP_NOT_ACTIVE',
      });
    });

    it("lets staff act on another member's expired record (MemberAccessGuard decides)", async () => {
      findFirst.mockResolvedValue(membership(MemberStatus.EXPIRED, manilaDate(-3), 'u-member'));
      await expect(guard.canActivate(httpCtx(staffToken(['members.edit']), params))).resolves.toBe(true);
    });
  });

  describe('chat socket events', () => {
    it('reads the user the gateway verified at connect', async () => {
      findFirst.mockResolvedValue(membership(MemberStatus.EXPIRED, manilaDate(-3)));
      await expect(guard.canActivate(wsCtx(memberToken()))).rejects.toMatchObject({ code: 'MEMBERSHIP_NOT_ACTIVE' });
      findFirst.mockResolvedValue(membership(MemberStatus.ACTIVE, manilaDate(3)));
      await expect(guard.canActivate(wsCtx(memberToken()))).resolves.toBe(true);
    });

    it('fails closed on a socket with no user', async () => {
      await expect(guard.canActivate(wsCtx(undefined))).rejects.toBeInstanceOf(UnauthorizedError);
    });
  });

  it('the decorator stores its options and adds the guard', () => {
    class Target {
      @RequireActiveMembership({ staffPermission: Permission.CHAT_MANAGE })
      route() {
        return undefined;
      }
    }
    const reflector = new Reflector();
    expect(reflector.get(REQUIRE_ACTIVE_MEMBERSHIP, Target.prototype.route)).toEqual({
      staffPermission: Permission.CHAT_MANAGE,
    });
    expect(reflector.get('__guards__', Target.prototype.route)).toEqual([ActiveMembershipGuard]);
  });
});
