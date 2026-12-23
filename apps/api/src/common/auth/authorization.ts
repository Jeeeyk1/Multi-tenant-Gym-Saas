import { ForbiddenError } from '../errors';
import { OrgRole, Permission } from '../enums';
import type { AuthenticatedUser } from '../types/auth.types';

// Authorization checks shared by every use case. Org tokens (gym owners signed in through
// the organization) are scoped by GymAccessGuard and hold every permission in their gyms when their
// org role manages gyms. Any other token type, or org role, fails closed: nothing passes implicitly.

/**
 * Org roles that manage their organization's gyms (docs/01-architecture/auth-and-rbac.md): every role
 * today. Listed rather than assumed, so a role added later gets no gym access until it is placed here.
 */
const ORG_ROLES_MANAGING_GYMS: ReadonlySet<string> = new Set<OrgRole>([OrgRole.OWNER, OrgRole.CO_OWNER, OrgRole.ORG_ADMIN]);

/** Billing is the owner's alone: CO_OWNER and ORG_ADMIN manage gyms but have no billing access (same doc). */
const ORG_ROLES_WITH_BILLING: ReadonlySet<string> = new Set<OrgRole>([OrgRole.OWNER]);
const BILLING_PERMISSIONS: ReadonlySet<string> = new Set<Permission>([Permission.BILLING_MANAGE]);

/** A gym token may only act on its own gym; an org token was scoped by GymAccessGuard. */
export function assertGymAccess(caller: AuthenticatedUser, gymId: string): void {
  const allowed = caller.type === 'org' || (caller.type === 'gym' && caller.gymId === gymId);
  if (!allowed) {
    throw new ForbiddenError('Access denied to this gym', 'GYM_ACCESS_DENIED');
  }
}

export function hasPermission(caller: AuthenticatedUser, permission: Permission): boolean {
  if (caller.type === 'org') {
    if (BILLING_PERMISSIONS.has(permission)) return ORG_ROLES_WITH_BILLING.has(caller.orgRole);
    return ORG_ROLES_MANAGING_GYMS.has(caller.orgRole);
  }
  return caller.type === 'gym' && caller.permissions.includes(permission);
}

export function assertPermission(caller: AuthenticatedUser, permission: Permission): void {
  if (!hasPermission(caller, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`, 'PERMISSION_DENIED');
  }
}

/** Passes when the caller holds at least one of `permissions`; the error names the first. */
export function assertAnyPermission(caller: AuthenticatedUser, ...permissions: Permission[]): void {
  if (!permissions.some((p) => hasPermission(caller, p))) {
    throw new ForbiddenError(`Missing permission: ${permissions[0]}`, 'PERMISSION_DENIED');
  }
}
