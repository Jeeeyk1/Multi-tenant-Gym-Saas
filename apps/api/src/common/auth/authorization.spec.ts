import { assertAnyPermission, assertGymAccess, assertPermission, hasPermission } from './authorization';
import { Permission } from '../enums';
import type { AuthenticatedUser } from '../types/auth.types';

const gymUser = (permissions: string[], gymId = 'gym-1'): AuthenticatedUser => ({
  sub: 'u1',
  type: 'gym',
  gymId,
  roles: ['STAFF'],
  permissions,
});
const orgUser: AuthenticatedUser = { sub: 'owner', type: 'org', organizationId: 'org-1', orgRole: 'OWNER' };

describe('authorization', () => {
  it('limits gym tokens to their own gym', () => {
    expect(() => assertGymAccess(gymUser([]), 'gym-1')).not.toThrow();
    expect(() => assertGymAccess(gymUser([]), 'gym-2')).toThrow(expect.objectContaining({ code: 'GYM_ACCESS_DENIED' }));
  });

  it('checks gym tokens for the permission', () => {
    expect(hasPermission(gymUser([Permission.MEMBERS_VIEW]), Permission.MEMBERS_VIEW)).toBe(true);
    expect(() => assertPermission(gymUser([]), Permission.MEMBERS_VIEW)).toThrow(
      expect.objectContaining({ code: 'PERMISSION_DENIED', message: 'Missing permission: members.view' }),
    );
  });

  it('lets org tokens through (GymAccessGuard already scoped them to their gyms)', () => {
    expect(hasPermission(orgUser, Permission.BILLING_MANAGE)).toBe(true);
    expect(() => assertGymAccess(orgUser, 'any-gym')).not.toThrow();
  });

  it.each(['OWNER', 'CO_OWNER', 'ORG_ADMIN'] as const)('lets an org %s manage gyms', (orgRole) => {
    expect(hasPermission({ ...orgUser, orgRole }, Permission.GYM_SETTINGS)).toBe(true);
  });

  it.each(['CO_OWNER', 'ORG_ADMIN'] as const)('gives an org %s no billing access', (orgRole) => {
    expect(hasPermission({ ...orgUser, orgRole }, Permission.BILLING_MANAGE)).toBe(false);
    expect(hasPermission({ ...orgUser, orgRole }, Permission.GYM_SETTINGS)).toBe(true);
  });

  it('fails closed for an org token whose role is not one that manages gyms', () => {
    const unknown = { ...orgUser, orgRole: 'VIEWER' } as unknown as AuthenticatedUser;
    const missing = { sub: 'o', type: 'org', organizationId: 'org-1' } as unknown as AuthenticatedUser;
    for (const caller of [unknown, missing]) {
      expect(hasPermission(caller, Permission.GYM_SETTINGS)).toBe(false);
      expect(() => assertPermission(caller, Permission.GYM_SETTINGS)).toThrow(expect.objectContaining({ code: 'PERMISSION_DENIED' }));
    }
  });

  it('fails closed for any other token type (no implicit pass for non-gym tokens)', () => {
    const admin = { sub: 'a1', type: 'system_admin', email: 'a@x.com' } as unknown as AuthenticatedUser;
    expect(hasPermission(admin, Permission.MEMBERS_VIEW)).toBe(false);
    expect(() => assertPermission(admin, Permission.MEMBERS_VIEW)).toThrow(expect.objectContaining({ code: 'PERMISSION_DENIED' }));
    expect(() => assertGymAccess(admin, 'gym-1')).toThrow(expect.objectContaining({ code: 'GYM_ACCESS_DENIED' }));
  });

  it('passes assertAnyPermission when one of the permissions is held', () => {
    expect(() => assertAnyPermission(gymUser([Permission.STAFF_MANAGE]), Permission.STAFF_VIEW, Permission.STAFF_MANAGE)).not.toThrow();
    expect(() => assertAnyPermission(gymUser([]), Permission.STAFF_VIEW, Permission.STAFF_MANAGE)).toThrow(
      expect.objectContaining({ message: 'Missing permission: staff.view' }),
    );
  });
});
