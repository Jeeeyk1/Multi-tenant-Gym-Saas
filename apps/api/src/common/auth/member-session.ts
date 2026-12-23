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

/**
 * True when a member-only gym token rests on a membership that no longer signs in: the row was
 * removed, or it is SUSPENDED or DELETED. Access tokens outlive those changes by up to their
 * lifetime, so gym-scoped routes and chat sockets ask this on every request (one lookup on the
 * unique (gym_id, user_id) index). Tokens with a staff role are not checked here: the person keeps
 * their staff access, and their next refresh drops the member role.
 */
export async function memberSessionEnded(prisma: PrismaService, user: GymAuthUser): Promise<boolean> {
  if (!isMemberOnlyToken(user)) return false;
  const member = await prisma.gymMember.findUnique({
    where: { gymId_userId: { gymId: user.gymId, userId: user.sub } },
    select: { status: true },
  });
  return !memberHasAccess(member);
}
