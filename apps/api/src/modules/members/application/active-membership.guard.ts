import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { ForbiddenError, UnauthorizedError } from '../../../common/errors';
import { hasPermission } from '../../../common/auth/authorization';
import { MEMBER_ROLE, MemberStatus, MembershipAccessErrorCode, type Permission } from '../../../common/enums';
import type { AuthenticatedUser, GymAuthUser } from '../../../common/types/auth.types';
import { effectiveMemberStatus } from '../domain/membership-expiry';

export const REQUIRE_ACTIVE_MEMBERSHIP = 'requireActiveMembership';

export interface RequireActiveMembershipOptions {
  /**
   * Staff holding this permission do the action as staff (e.g. chat.manage removing a message), so their own
   * membership isn't checked. The use case still decides what they may do.
   */
  staffPermission?: Permission;
}

/** A token with only the MEMBER role: a member, not staff who also train here. */
const isMemberOnly = (caller: GymAuthUser) => caller.roles.length > 0 && caller.roles.every((role) => role === MEMBER_ROLE);

/**
 * Enforces @RequireActiveMembership() (core-flows §13: an expired membership is read-only). Runs after the
 * controller's JwtAuthGuard over HTTP and after SocketSessionGuard on chat socket events.
 *
 * Whose membership counts:
 * - a route with `:memberId`: that member, when it is the caller's own record. Staff acting on another member's
 *   record pass (MemberAccessGuard has already checked they may).
 * - otherwise: the caller's own membership at the token's gym.
 * Passes when that membership is ACTIVE now (`effectiveMemberStatus`), for org tokens, for staff without a
 * membership here, and for staff holding the route's `staffPermission`. A member-only token with no membership left
 * (the account was deleted) is refused, as the chat send gate does.
 */
@Injectable()
export class ActiveMembershipGuard implements CanActivate {
  private readonly logger = new Logger(ActiveMembershipGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options =
      this.reflector.getAllAndOverride<RequireActiveMembershipOptions | undefined>(REQUIRE_ACTIVE_MEMBERSHIP, [
        context.getHandler(),
        context.getClass(),
      ]) ?? {};

    const { user, memberId } = this.callerOf(context);
    // Fail closed: the decorator sits under the auth guard, so a missing user means it was wired in the wrong order.
    if (!user) throw new UnauthorizedError('Authentication required');
    // Org tokens own the gym and have no membership. Any other token type shouldn't reach here: refuse it.
    if (user.type === 'org') return true;
    if (user.type !== 'gym') throw new UnauthorizedError('Authentication required');
    if (options.staffPermission && hasPermission(user, options.staffPermission)) return true;

    const select = { userId: true, status: true, expiryDate: true, gym: { select: { timezone: true } } } as const;
    const member = memberId
      ? await this.prisma.gymMember.findFirst({ where: { id: memberId, gymId: user.gymId }, select })
      : await this.prisma.gymMember.findFirst({ where: { gymId: user.gymId, userId: user.sub }, select });

    if (memberId && member?.userId !== user.sub) return true;
    if (!member) {
      if (isMemberOnly(user)) throw notActive(null);
      return true;
    }

    const status = effectiveMemberStatus(member, member.gym.timezone);
    if (status !== MemberStatus.ACTIVE) {
      this.logger.debug(`refused ${status} membership user=${user.sub} gym=${user.gymId}`);
      throw notActive(status);
    }
    return true;
  }

  private callerOf(context: ExecutionContext): { user: AuthenticatedUser | null; memberId?: string } {
    if (context.getType() === 'ws') {
      const client = context.switchToWs().getClient<{ data?: { user?: AuthenticatedUser } }>();
      return { user: client.data?.user ?? null };
    }
    const request = context.switchToHttp().getRequest<Request>();
    const memberId = request.params?.memberId;
    return {
      user: (request.user as AuthenticatedUser | undefined) ?? null,
      memberId: typeof memberId === 'string' && memberId ? memberId : undefined,
    };
  }
}

function notActive(status: string | null): ForbiddenError {
  const message =
    status === MemberStatus.EXPIRED
      ? 'Your membership has expired. Renew it at your gym to continue.'
      : 'Your membership is not active.';
  return new ForbiddenError(message, MembershipAccessErrorCode.MEMBERSHIP_NOT_ACTIVE);
}
