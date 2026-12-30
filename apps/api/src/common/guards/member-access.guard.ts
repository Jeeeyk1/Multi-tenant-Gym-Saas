import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors';
import type { AuthenticatedUser } from '../types/auth.types';
import { MemberStatus, Permission } from '../enums';

const READ_PERMISSION = Permission.MEMBERS_DETAILS;
const WRITE_PERMISSION = Permission.MEMBERS_EDIT;

/**
 * Guards routes shaped `/gyms/:gymId/members/:memberId/...`. Must run after
 * JwtAuthGuard (it reads `request.user`).
 *
 * 1. The member must belong to `:gymId` — otherwise 404, so a member id from
 *    another gym can never be acted on through the caller's own gym.
 * 2. A gym-token caller must either be that member, or be staff holding
 *    `members.details` (GET) / `members.edit` (anything else).
 *
 * Org tokens pass: GymAccessGuard has already confirmed they may act on `:gymId`.
 * (System admin tokens never get this far: JwtAuthGuard refuses them.)
 */
@Injectable()
export class MemberAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const { gymId, memberId } = request.params;
    const user = request.user as AuthenticatedUser | undefined;
    if (!user || !gymId || !memberId) {
      throw new ForbiddenError('Access denied', 'MEMBER_ACCESS_DENIED');
    }

    const member = await this.prisma.gymMember.findFirst({
      where: { id: memberId, gymId },
      select: { userId: true, status: true },
    });
    if (!member) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    // A deleted account is kept only for the gym's records: history can be read, nothing new written.
    if (member.status === MemberStatus.DELETED && request.method !== 'GET') {
      throw new ConflictError('This member was removed or deleted their account', 'MEMBER_DELETED');
    }

    if (user.type === 'org') return true;
    if (user.type !== 'gym') throw new ForbiddenError('Access denied', 'MEMBER_ACCESS_DENIED');
    if (member.userId === user.sub) return true;

    const required = request.method === 'GET' ? READ_PERMISSION : WRITE_PERMISSION;
    if (!user.permissions?.includes(required)) {
      throw new ForbiddenError('Access denied', 'MEMBER_ACCESS_DENIED');
    }
    return true;
  }
}
