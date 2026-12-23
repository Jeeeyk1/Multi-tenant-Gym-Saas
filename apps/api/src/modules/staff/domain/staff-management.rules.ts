import { ForbiddenError } from '../../../common/errors';
import { OrgRole, StaffRole } from '../../../common/enums';
import type { AuthenticatedUser } from '../../../common/types/auth.types';

interface TargetStaff {
  userId: string;
  roles: { role: { name: string } }[];
}

/**
 * Limits what a gym-level caller with `staff.manage` may do to a staff record,
 * so the permission cannot be used to take over the gym:
 *
 * - nobody changes their own roles or deactivates themself (gym callers);
 * - only an owner may grant or remove the owner role, or act on an owner: a gym owner, or the
 *   organization's OWNER. The gym owner role carries billing, which CO_OWNER and ORG_ADMIN don't have
 *   (docs/01-architecture/auth-and-rbac.md), so they can't hand it out either.
 */

/** A gym owner, or the organization's OWNER. */
function mayManageOwnerRole(caller: AuthenticatedUser): boolean {
  if (caller.type === 'org') return caller.orgRole === OrgRole.OWNER;
  return caller.type === 'gym' && caller.roles.includes(StaffRole.OWNER);
}

/** Only an owner may make someone else an owner. */
export function assertCanGrantRole(caller: AuthenticatedUser, roleName: string): void {
  if (roleName !== StaffRole.OWNER) return;
  if (!mayManageOwnerRole(caller)) {
    throw new ForbiddenError('Only a gym owner can manage the owner role', 'OWNER_ROLE_PROTECTED');
  }
}

export function assertCanManageStaff(
  caller: AuthenticatedUser,
  target: TargetStaff,
  roleName?: string,
): void {
  if (caller.type === 'gym' && target.userId === caller.sub) {
    throw new ForbiddenError('You cannot change your own staff access', 'CANNOT_MANAGE_SELF');
  }

  if (mayManageOwnerRole(caller)) return;

  const targetIsOwner = target.roles.some((r) => r.role.name === StaffRole.OWNER);
  if (targetIsOwner || roleName === StaffRole.OWNER) {
    throw new ForbiddenError('Only a gym owner can manage the owner role', 'OWNER_ROLE_PROTECTED');
  }
}
