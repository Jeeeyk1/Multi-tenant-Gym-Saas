import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { UserTokenType } from '../../../../common/enums';
import { inviteExpiresAt } from '../../../../common/auth/invite-expiry';
import { issueOneTimeToken } from '../../../../common/auth/token-hash';
import { normalizeEmail } from '../../../../common/dto/normalize-email';


@Injectable()
export class StaffRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** `hasPassword` says whether the user can already sign in, without passing the hash around. */
  async findUserByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true, email: true, fullName: true, isActive: true, passwordHash: true },
    });
    if (!user) return null;
    const { passwordHash, ...rest } = user;
    return { ...rest, hasPassword: passwordHash !== null };
  }

  findGymForInvite(gymId: string) {
    return this.prisma.gym.findUnique({
      where: { id: gymId },
      select: { name: true, code: true },
    });
  }

  findRoleById(roleId: string) {
    return this.prisma.role.findUnique({
      where: { id: roleId },
      select: { id: true, name: true },
    });
  }

  findStaffById(staffId: string, gymId: string) {
    return this.prisma.gymStaff.findFirst({
      where: { id: staffId, gymId },
      select: {
        id: true,
        gymId: true,
        userId: true,
        isActive: true,
        user: { select: { id: true, email: true, fullName: true } },
        roles: {
          select: {
            id: true,
            roleId: true,
            role: { select: { id: true, name: true } },
          },
        },
      },
    });
  }

  findStaffByUserId(userId: string, gymId: string) {
    return this.prisma.gymStaff.findUnique({
      where: { gymId_userId: { gymId, userId } },
      select: { id: true, isActive: true },
    });
  }

  findStaffRoleAssignment(gymStaffId: string, roleId: string) {
    return this.prisma.gymStaffRole.findUnique({
      where: { gymStaffId_roleId: { gymStaffId, roleId } },
      select: { id: true },
    });
  }

  /**
   * Creates a user (if new) + gym_staff record + invite token in one transaction.
   * If user already exists by email, skips user creation and links the existing user.
   * No token is issued when `issueInviteToken` is false (the user already has a password),
   * so an invite can never be used to set someone else's password.
   */
  async inviteStaff(input: {
    gymId: string;
    email: string;
    fullName: string;
    phone?: string;
    existingUserId?: string;
    /** Given in the same transaction, so an invite never ends up with no role. */
    roleName?: string;
    invitedBy?: string;
    issueInviteToken: boolean;
  }): Promise<{ staffId: string; userId: string; inviteToken: string | null }> {
    const expiresAt = inviteExpiresAt();

    return this.prisma.$transaction(async (tx) => {
      let userId = input.existingUserId;

      if (!userId) {
        const user = await tx.user.create({
          data: {
            email: normalizeEmail(input.email),
            fullName: input.fullName,
            phone: input.phone,
          },
          select: { id: true },
        });
        userId = user.id;
      }

      const staff = await tx.gymStaff.create({
        data: { gymId: input.gymId, userId },
        select: { id: true },
      });

      if (input.roleName) {
        const role = await tx.role.findUniqueOrThrow({ where: { name: input.roleName }, select: { id: true } });
        await tx.gymStaffRole.create({ data: { gymStaffId: staff.id, roleId: role.id, assignedBy: input.invitedBy } });
      }

      if (!input.issueInviteToken) return { staffId: staff.id, userId, inviteToken: null };

      const inviteToken = issueOneTimeToken();

      await tx.userToken.create({
        data: {
          userId,
          tokenHash: inviteToken.hash,
          type: UserTokenType.INVITE,
          expiresAt,
        },
      });

      return { staffId: staff.id, userId, inviteToken: inviteToken.raw };
    });
  }

  async deactivate(staffId: string) {
    return this.prisma.gymStaff.update({
      where: { id: staffId },
      data: { isActive: false },
      select: { id: true, isActive: true },
    });
  }

  async assignRole(gymStaffId: string, roleId: string, assignedBy: string) {
    return this.prisma.gymStaffRole.create({
      data: { gymStaffId, roleId, assignedBy },
      select: { id: true, roleId: true, assignedAt: true },
    });
  }

  async removeRole(gymStaffId: string, roleId: string) {
    return this.prisma.gymStaffRole.delete({
      where: { gymStaffId_roleId: { gymStaffId, roleId } },
    });
  }

  listRoles() {
    return this.prisma.role.findMany({
      select: { id: true, name: true, description: true },
      orderBy: { name: 'asc' },
    });
  }

  /** `activationPending` is true until the person sets a password from their invite email. */
  async listStaff(gymId: string) {
    const rows = await this.prisma.gymStaff.findMany({
      where: { gymId },
      select: {
        id: true,
        isActive: true,
        joinedAt: true,
        user: {
          select: { id: true, email: true, fullName: true, phone: true, passwordHash: true },
        },
        roles: {
          select: {
            id: true,
            assignedAt: true,
            role: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });
    return rows.map(({ user: { passwordHash, ...user }, ...row }) => ({
      ...row,
      user,
      activationPending: passwordHash === null,
    }));
  }

  async userHasPassword(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
    return user?.passwordHash != null;
  }

  /**
   * Replaces the user's unused invite links with a new one, so only the latest email works.
   */
  async reissueInviteToken(userId: string): Promise<string> {
    const inviteToken = issueOneTimeToken();
    await this.prisma.$transaction([
      this.prisma.userToken.updateMany({
        where: { userId, type: UserTokenType.INVITE, isUsed: false },
        data: { isUsed: true },
      }),
      this.prisma.userToken.create({
        data: { userId, tokenHash: inviteToken.hash, type: UserTokenType.INVITE, expiresAt: inviteExpiresAt() },
      }),
    ]);
    return inviteToken.raw;
  }
}
