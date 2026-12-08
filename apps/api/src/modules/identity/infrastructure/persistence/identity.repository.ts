import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import type { RoleOverride } from '../../../../common/auth/role-settings';
import { UserTokenType } from '../../../../common/enums';
import { hashToken, issueOneTimeToken, issueToken } from '../../../../common/auth/token-hash';

export interface RefreshTokenContext {
  type: 'org' | 'gym';
  organizationId?: string;
  gymId?: string;
}

@Injectable()
export class IdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  findOrgBySlug(slug: string) {
    return this.prisma.organization.findFirst({
      where: { slug: slug.toLowerCase(), status: 'ACTIVE' },
      select: { id: true, name: true, slug: true },
    });
  }

  async findGymCode(gymId: string): Promise<string | null> {
    const gym = await this.prisma.gym.findUnique({ where: { id: gymId }, select: { code: true } });
    return gym?.code ?? null;
  }

  findGymByCode(code: string) {
    return this.prisma.gym.findFirst({
      where: { code: code.toUpperCase(), status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        code: true,
        profile: { select: { primaryColor: true, secondaryColor: true, logoUrl: true } },
      },
    });
  }

  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        fullName: true,
        passwordHash: true,
        isActive: true,
        emailVerifiedAt: true,
      },
    });
  }

  findOrgMember(userId: string, organizationId: string) {
    return this.prisma.organizationMember.findFirst({
      where: { userId, organizationId },
      select: { role: true },
    });
  }

  /**
   * Find an active gym staff record with all their assigned roles and permissions.
   * Returns null if user is not an active staff member at this gym.
   */
  findGymStaffWithPermissions(userId: string, gymId: string) {
    return this.prisma.gymStaff.findFirst({
      where: { userId, gymId, isActive: true },
      select: {
        id: true,
        roles: {
          select: {
            role: {
              select: {
                name: true,
                rolePermissions: {
                  select: {
                    permission: {
                      select: { key: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  }

  /** The gym's changes to its roles' permissions (role settings), for building the token. */
  async findGymRoleOverrides(gymId: string): Promise<RoleOverride[]> {
    const rows = await this.prisma.gymRolePermissionOverride.findMany({
      where: { gymId },
      select: { isGranted: true, role: { select: { name: true } }, permission: { select: { key: true } } },
    });
    return rows.map((r) => ({ roleName: r.role.name, permissionKey: r.permission.key, isGranted: r.isGranted }));
  }

  findGymMember(userId: string, gymId: string) {
    return this.prisma.gymMember.findFirst({
      where: { userId, gymId },
      select: { id: true },
    });
  }

  /**
   * Generate a cryptographically random refresh token string.
   * Returns both the raw token (sent to client) and the hash (stored in DB).
   */
  generateRefreshTokenPair(): { raw: string; hash: string } {
    return issueToken(48);
  }

  hashToken(raw: string): string {
    return hashToken(raw);
  }

  async saveRefreshToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
    context: RefreshTokenContext,
  ): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        deviceInfo: context as object,
      },
    });
  }

  findRefreshToken(tokenHash: string) {
    return this.prisma.refreshToken.findFirst({
      where: {
        tokenHash,
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        userId: true,
        deviceInfo: true,
      },
    });
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash },
      data: { isRevoked: true },
    });
  }

  async revokeRefreshTokenById(id: string): Promise<void> {
    await this.prisma.refreshToken.update({
      where: { id },
      data: { isRevoked: true },
    });
  }

  /** `token` is the raw value from the link; only its hash is stored. */
  findInviteToken(token: string) {
    return this.prisma.userToken.findFirst({
      where: {
        tokenHash: hashToken(token),
        type: { in: [UserTokenType.INVITE, UserTokenType.MEMBER_INVITE] },
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true, type: true },
    });
  }

  /**
   * Where a newly activated web user signs in: their first active gym (staff and gym owners),
   * otherwise their organisation (organisation owners who have no gym yet).
   */
  findWebSignInTarget(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        gymStaff: { where: { isActive: true }, take: 1, select: { gym: { select: { code: true } } } },
        organizationMembers: { take: 1, select: { organization: { select: { slug: true } } } },
      },
    });
  }

  findUserWithFirstGymStaff(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        fullName: true,
        gymStaff: {
          where: { isActive: true },
          take: 1,
          select: {
            gym: { select: { name: true, code: true } },
          },
        },
      },
    });
  }

  findUserWithFirstGymMember(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        fullName: true,
        gymMembers: {
          orderBy: { joinedAt: 'desc' },
          take: 1,
          select: {
            gym: { select: { name: true, code: true, profile: { select: { logoUrl: true, primaryColor: true } } } },
          },
        },
      },
    });
  }

  /** `token` is the raw value from the link; only its hash is stored. */
  findResetToken(token: string) {
    return this.prisma.userToken.findFirst({
      where: {
        tokenHash: hashToken(token),
        type: UserTokenType.PASSWORD_RESET,
        isUsed: false,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, userId: true },
    });
  }

  /** Returns the raw token for the email; the database keeps only its hash. */
  async createPasswordResetToken(userId: string): Promise<string> {
    const token = issueOneTimeToken();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await this.prisma.$transaction([
      this.prisma.userToken.updateMany({
        where: { userId, type: UserTokenType.PASSWORD_RESET, isUsed: false },
        data: { isUsed: true },
      }),
      this.prisma.userToken.create({
        data: { userId, tokenHash: token.hash, type: UserTokenType.PASSWORD_RESET, expiresAt },
      }),
    ]);

    return token.raw;
  }

  async resetPassword(userId: string, passwordHash: string, tokenId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, updatedAt: new Date() },
      }),
      this.prisma.userToken.update({
        where: { id: tokenId },
        data: { isUsed: true },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      }),
    ]);
  }

  async activateAccount(
    userId: string,
    passwordHash: string,
    tokenId: string,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          emailVerifiedAt: new Date(),
          updatedAt: new Date(),
        },
      }),
      this.prisma.userToken.update({
        where: { id: tokenId },
        data: { isUsed: true },
      }),
    ]);
  }

  findUserById(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, fullName: true },
    });
  }

  findSystemAdminByEmail(email: string) {
    return this.prisma.systemAdmin.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, passwordHash: true },
    });
  }
}
