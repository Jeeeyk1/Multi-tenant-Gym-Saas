import { gymSessionEnded, isMemberOnlyToken, memberHasAccess } from './member-session';
import type { GymAuthUser } from '../types/auth.types';

describe('member session', () => {
  const findMember = jest.fn();
  const findStaff = jest.fn();
  const prisma = { gymMember: { findUnique: findMember }, gymStaff: { findUnique: findStaff } } as never;
  const token = (roles: string[]): GymAuthUser => ({ sub: 'u1', type: 'gym', gymId: 'g1', roles, permissions: [] });
  const account = { isActive: true, deletedAt: null };
  const where = { gymId_userId: { gymId: 'g1', userId: 'u1' } };

  beforeEach(() => {
    findMember.mockReset();
    findStaff.mockReset();
  });

  it('memberHasAccess: active and expired sign in; suspended, deleted and missing do not', () => {
    expect(memberHasAccess({ status: 'ACTIVE' })).toBe(true);
    expect(memberHasAccess({ status: 'EXPIRED' })).toBe(true);
    expect(memberHasAccess({ status: 'SUSPENDED' })).toBe(false);
    expect(memberHasAccess({ status: 'DELETED' })).toBe(false);
    expect(memberHasAccess(null)).toBe(false);
  });

  it('isMemberOnlyToken: only MEMBER', () => {
    expect(isMemberOnlyToken({ roles: ['MEMBER'] })).toBe(true);
    expect(isMemberOnlyToken({ roles: ['TRAINER', 'MEMBER'] })).toBe(false);
    expect(isMemberOnlyToken({ roles: [] })).toBe(false);
  });

  describe('member-only token', () => {
    it('reads only the membership, with the user', async () => {
      findMember.mockResolvedValue({ status: 'ACTIVE', user: account });
      await expect(gymSessionEnded(prisma, token(['MEMBER']))).resolves.toBe(false);
      expect(findMember).toHaveBeenCalledWith({
        where,
        select: { status: true, user: { select: { isActive: true, deletedAt: true } } },
      });
      expect(findStaff).not.toHaveBeenCalled();
    });

    it.each([
      ['removed', null],
      ['suspended', { status: 'SUSPENDED', user: account }],
      ['deleted', { status: 'DELETED', user: account }],
      ['a deactivated user', { status: 'ACTIVE', user: { isActive: false, deletedAt: null } }],
      ['a deleted user', { status: 'ACTIVE', user: { isActive: true, deletedAt: new Date() } }],
    ])('ends for %s', async (_label, row) => {
      findMember.mockResolvedValue(row);
      await expect(gymSessionEnded(prisma, token(['MEMBER']))).resolves.toBe(true);
    });
  });

  describe('token with a staff role', () => {
    const staffRow = (over: object = {}) => ({ isActive: true, user: account, _count: { roles: 1 }, ...over });

    it('passes active staff with a role, without reading the membership', async () => {
      findStaff.mockResolvedValue(staffRow());
      await expect(gymSessionEnded(prisma, token(['TRAINER', 'MEMBER']))).resolves.toBe(false);
      expect(findStaff).toHaveBeenCalledWith({
        where,
        select: { isActive: true, user: { select: { isActive: true, deletedAt: true } }, _count: { select: { roles: true } } },
      });
      expect(findMember).not.toHaveBeenCalled();
    });

    it.each([
      ['deactivated staff', staffRow({ isActive: false })],
      ['staff left without a role', staffRow({ _count: { roles: 0 } })],
      ['no staff row', null],
      ['a deactivated user', staffRow({ user: { isActive: false, deletedAt: null } })],
      ['a deleted user', staffRow({ user: { isActive: true, deletedAt: new Date() } })],
    ])('ends for %s', async (_label, row) => {
      findStaff.mockResolvedValue(row);
      await expect(gymSessionEnded(prisma, token(['STAFF']))).resolves.toBe(true);
    });

    it('ends for a deactivated trainer who is also a member (staff permissions are gone)', async () => {
      findStaff.mockResolvedValue(staffRow({ isActive: false }));
      await expect(gymSessionEnded(prisma, token(['TRAINER', 'MEMBER']))).resolves.toBe(true);
      expect(findMember).not.toHaveBeenCalled();
    });

    it('passes a token with no role while the staff row is active (sign-in issues one)', async () => {
      findStaff.mockResolvedValue(staffRow({ _count: { roles: 0 } }));
      await expect(gymSessionEnded(prisma, token([]))).resolves.toBe(false);
    });
  });
});
