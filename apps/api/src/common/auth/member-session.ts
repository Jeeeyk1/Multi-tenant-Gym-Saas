import type { PrismaService } from '../prisma/prisma.service';
import { MEMBER_ROLE, MemberStatus } from '../enums';
import type { GymAuthUser } from '../types/auth.types';

/**
 * Membership statuses that still sign in as a member. Expired members can sign in to see that
 * they need to renew; suspended and deleted ones can't.
 */
const MEMBER_ACCESS_STATUSES: ReadonlySet<string> = new Set([MemberStatus.ACTIVE, MemberStatus.EXPIRED]);

export function memberHasAccess(member: { status: string } | null | undefined): boolean {
  return Boolean(member && MEMBER_ACCESS_STATUSES.has(member.status));
}

/** A gym token whose only role is MEMBER: a member, not staff who also train here. */
export function isMemberOnlyToken(user: Pick<GymAuthUser, 'roles'>): boolean {
  return Array.isArray(user.roles) && user.roles.length > 0 && user.roles.every((role) => role === MEMBER_ROLE);
}

const ACCOUNT_SELECT = { select: { isActive: true, deletedAt: true } } as const;

function accountActive(account: { isActive: boolean; deletedAt: Date | null } | null | undefined): boolean {
  return Boolean(account?.isActive && !account.deletedAt);
}

/**
 * True when the access the gym token was issued for is gone. Access tokens outlive a removal,
 * suspension or deactivation by up to their lifetime, so gym-scoped routes and chat sockets ask
 * this on every request. One lookup on a unique (gym_id, user_id) index, with the user row joined:
 *
 * - The user must still be active and not deleted (as at refresh).
 * - A token with a staff role rests on staff access: the gym_staff row must be active and still
 *   hold a role. Its permissions come from that access, so a deactivated trainer who is also a
 *   member is refused too; their next sign-in gives a member token. Their membership isn't read:
 *   staff whose membership ends keep their staff access, and their next refresh drops the member role.
 * - A member-only token rests on the membership: it must still sign in (not removed, SUSPENDED or
 *   DELETED; EXPIRED signs in).
 *
 * A gym token with no role at all (staff left without a role at sign-in) needs an active staff row.
 */
export async function gymSessionEnded(prisma: PrismaService, user: GymAuthUser): Promise<boolean> {
  const where = { gymId_userId: { gymId: user.gymId, userId: user.sub } };

  if (isMemberOnlyToken(user)) {
    const member = await prisma.gymMember.findUnique({ where, select: { status: true, user: ACCOUNT_SELECT } });
    return !(member && accountActive(member.user) && memberHasAccess(member));
  }

  const staff = await prisma.gymStaff.findUnique({
    where,
    select: { isActive: true, user: ACCOUNT_SELECT, _count: { select: { roles: true } } },
  });
  const claimsRole = Array.isArray(user.roles) && user.roles.some((role) => role !== MEMBER_ROLE);
  const staffGrants = Boolean(staff?.isActive && (!claimsRole || staff._count.roles > 0));
  return !(staff && accountActive(staff.user) && staffGrants);
}
