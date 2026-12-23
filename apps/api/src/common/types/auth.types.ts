import type { OrgRole } from '../enums';

/**
 * JWT payload shapes for the two login tiers.
 *
 * OrgAuthUser  — issued by POST /auth/org/login
 *                Contains organizationId and orgRole. No gym context.
 *
 * GymAuthUser  — issued by POST /auth/gym/login
 *                Contains gymId, roles, and flattened permissions.
 *                This is the token used for all gym-scoped operations.
 *
 * Both are signed with JWT_SECRET and carry aud "app". SystemAdminAuthUser is signed with
 * JWT_ADMIN_SECRET and carries aud "admin" (see common/auth/access-token.service.ts).
 */

export interface OrgAuthUser {
  /** maps to users.id */
  sub: string;
  type: 'org';
  organizationId: string;
  orgRole: `${OrgRole}`;
}

export interface GymAuthUser {
  /** maps to users.id */
  sub: string;
  type: 'gym';
  gymId: string;
  /** The gym's login code (e.g. DEVGYM), for clients that link back to the gym's sign-in page. */
  gymCode?: string;
  /** Role names — for informational purposes only. Always check permissions. */
  roles: string[];
  /**
   * Flattened union of all assigned roles' permissions.
   * Built at login time. Use @RequirePermission() to enforce.
   * e.g. ['members.view', 'checkins.manage', 'staff.manage']
   */
  permissions: string[];
}

export interface SystemAdminAuthUser {
  sub: string;
  type: 'system_admin';
  email: string;
  /** The admin's session_version at sign-in. SystemAdminGuard refuses the token once the row's differs. */
  sessionVersion: number;
}

/** Issued after a correct admin password; only the /auth/admin/mfa/* routes accept it (5 minutes). */
export interface AdminMfaTokenPayload {
  sub: string;
  type: 'admin_mfa';
  /** The admin's session_version at the password step; the MFA routes refuse the token once it changes. */
  sessionVersion: number;
}

/** What JwtAuthGuard puts on request.user. Admin tokens never pass JwtAuthGuard. */
export type AuthenticatedUser = OrgAuthUser | GymAuthUser;
