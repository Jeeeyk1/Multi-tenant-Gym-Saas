import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import type { RoleOverride } from '../../../../common/auth/role-settings';
import { UserTokenType } from '../../../../common/enums';
import { hashToken, issueOneTimeToken, issueToken } from '../../../../common/auth/token-hash';
import { normalizeEmail } from '../../../../common/dto/normalize-email';

/** Links that let someone set the account's password. Using one cancels the others. */
const ONE_TIME_LINK_TYPES = [UserTokenType.INVITE, UserTokenType.MEMBER_INVITE, UserTokenType.PASSWORD_RESET];

export interface RefreshTokenContext {
  type: 'org' | 'gym';
  organizationId?: string;
  gymId?: string;
  /** ISO time of the sign-in this token descends from; carried through every rotation (absolute session life). */
  sessionStartedAt?: string;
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

  /** The gym's code while it is active; null for a suspended or unknown gym. */
  async findActiveGymCode(gymId: string): Promise<string | null> {
    const gym = await this.prisma.gym.findFirst({ where: { id: gymId, status: 'ACTIVE' }, select: { code: true } });
    return gym?.code ?? null;
  }

  async isOrganizationActive(organizationId: string): Promise<boolean> {
    const org = await this.prisma.organization.findFirst({
      where: { id: organizationId, status: 'ACTIVE' },
      select: { id: true },
    });
    return Boolean(org);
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
      where: { email: normalizeEmail(email) },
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

  /** The user's membership at this gym, any status; callers decide which statuses give access. */
  findGymMember(userId: string, gymId: string) {
    return this.prisma.gymMember.findFirst({
      where: { userId, gymId },
      select: { id: true, status: true },
    });
  }

  /** False for a deactivated, deleted or unknown user. */
  async isUserActive(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, deletedAt: true },
    });
    return Boolean(user?.isActive && !user.deletedAt);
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

  /** Any state (revoked and expired included), so the caller can tell a reused token apart. */
  findRefreshToken(tokenHash: string) {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        deviceInfo: true,
        isRevoked: true,
        replacedAt: true,
        expiresAt: true,
      },
    });
  }

  /**
   * Revokes the presented token and stores its replacement in one transaction. The revoke is
   * conditional, so of two requests presenting the same token only one gets a new one.
   * False when the token was already revoked (nothing is created).
   */
  async rotateRefreshToken(
    oldTokenId: string,
    next: { userId: string; tokenHash: string; expiresAt: Date; context: RefreshTokenContext },
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.updateMany({
        where: { id: oldTokenId, isRevoked: false },
        data: { isRevoked: true, replacedAt: new Date() },
      });
      if (count !== 1) return false;
      await tx.refreshToken.create({
        data: {
          userId: next.userId,
          tokenHash: next.tokenHash,
          expiresAt: next.expiresAt,
          deviceInfo: next.context as object,
        },
      });
      return true;
    });
  }

  /** Every active refresh token of the user, on every device and gym. Returns how many. */
  async revokeAllRefreshTokens(userId: string): Promise<number> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    });
    return count;
  }

  /**
   * Ends what keeps the user's sessions at one gym alive, in one transaction: their active refresh tokens for the gym
   * (gym sign-ins carry the gym id) and their push tokens there. A push token with no gym (registered before 0072)
   * gets every gym's pushes, like the send queries treat it, so it goes too; the app registers again at sign-in.
   */
  async revokeGymSessionTokens(userId: string, gymId: string): Promise<{ refreshTokens: number; deviceTokens: number }> {
    const [refresh, devices] = await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany({
        where: { userId, isRevoked: false, deviceInfo: { path: ['gymId'], equals: gymId } },
        data: { isRevoked: true },
      }),
      this.prisma.deviceToken.deleteMany({ where: { userId, OR: [{ gymId }, { gymId: null }] } }),
    ]);
    return { refreshTokens: refresh.count, deviceTokens: devices.count };
  }

  /** Deletes the push token only if it belongs to `userId`. Returns how many rows went (0 or 1). */
  async deleteUserDeviceToken(userId: string, token: string): Promise<number> {
    const { count } = await this.prisma.deviceToken.deleteMany({ where: { token, userId } });
    return count;
  }

  /** Every active refresh token issued for this gym, whoever holds it. Returns how many. */
  async revokeAllGymRefreshTokens(gymId: string): Promise<number> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { isRevoked: false, deviceInfo: { path: ['gymId'], equals: gymId } },
      data: { isRevoked: true },
    });
    return count;
  }

  /** Users with active staff access at the gym who hold the role. */
  async findActiveStaffUserIdsWithRole(gymId: string, roleName: string): Promise<string[]> {
    const rows = await this.prisma.gymStaff.findMany({
      where: { gymId, isActive: true, roles: { some: { role: { name: roleName } } } },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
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

  /**
   * Uses the reset link and sets the password, in one transaction. The link is marked used with a
   * conditional update, so of two requests with the same link only one succeeds. The user's other
   * open invite and reset links are cancelled and every session is signed out.
   * False (nothing changed) when the link was already used or has expired.
   */
  async resetPassword(userId: string, passwordHash: string, tokenId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.useOneTimeToken(tx, userId, tokenId))) return false;
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, updatedAt: new Date() },
      });
      await tx.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      });
      return true;
    });
  }

  /**
   * Uses the invite link, sets the password and marks the email verified, in one transaction.
   * Same conditional use and cancelling of the other open links as `resetPassword`.
   * False (nothing changed) when the link was already used or has expired.
   */
  async activateAccount(userId: string, passwordHash: string, tokenId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.useOneTimeToken(tx, userId, tokenId))) return false;
      await tx.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          emailVerifiedAt: new Date(),
          updatedAt: new Date(),
        },
      });
      return true;
    });
  }

  /** Marks the link used only if it still is unused and unexpired; then cancels the user's other open links. */
  private async useOneTimeToken(tx: Prisma.TransactionClient, userId: string, tokenId: string): Promise<boolean> {
    const now = new Date();
    const { count } = await tx.userToken.updateMany({
      where: { id: tokenId, userId, isUsed: false, expiresAt: { gt: now } },
      data: { isUsed: true },
    });
    if (count !== 1) return false;
    await tx.userToken.updateMany({
      where: { userId, isUsed: false, type: { in: ONE_TIME_LINK_TYPES } },
      data: { isUsed: true },
    });
    return true;
  }

  findUserById(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, fullName: true },
    });
  }

  findSystemAdminByEmail(email: string) {
    return this.prisma.systemAdmin.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true, email: true, passwordHash: true, mfaEnabledAt: true, isActive: true, sessionVersion: true },
    });
  }

  findSystemAdminForMfa(adminId: string) {
    return this.prisma.systemAdmin.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        email: true,
        mfaSecretEncrypted: true,
        mfaEnabledAt: true,
        mfaLastUsedStep: true,
        isActive: true,
        sessionVersion: true,
      },
    });
  }

  /** Stores a new pending secret. False when the admin already finished enrolling. */
  async saveAdminPendingMfaSecret(adminId: string, secretEncrypted: string): Promise<boolean> {
    const { count } = await this.prisma.systemAdmin.updateMany({
      where: { id: adminId, mfaEnabledAt: null },
      data: { mfaSecretEncrypted: secretEncrypted, mfaLastUsedStep: null },
    });
    return count === 1;
  }

  /**
   * Finishes enrolment: marks MFA enabled, records the code's time step and replaces the backup
   * codes, in one transaction. False when another request enabled it first.
   */
  async enableAdminMfa(adminId: string, step: number, backupCodeHashes: string[]): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.systemAdmin.updateMany({
        where: { id: adminId, mfaEnabledAt: null, mfaSecretEncrypted: { not: null } },
        data: { mfaEnabledAt: new Date(), mfaLastUsedStep: step },
      });
      if (count !== 1) return false;
      await tx.systemAdminBackupCode.deleteMany({ where: { systemAdminId: adminId } });
      await tx.systemAdminBackupCode.createMany({
        data: backupCodeHashes.map((codeHash) => ({ systemAdminId: adminId, codeHash })),
      });
      return true;
    });
  }

  /**
   * Records an accepted code's time step. Conditional, so two requests with the same code
   * (or an older one) can't both succeed, across workers. False when the step was already used.
   */
  async recordAdminMfaStep(adminId: string, step: number): Promise<boolean> {
    const { count } = await this.prisma.systemAdmin.updateMany({
      where: {
        id: adminId,
        mfaEnabledAt: { not: null },
        OR: [{ mfaLastUsedStep: null }, { mfaLastUsedStep: { lt: step } }],
      },
      data: { mfaLastUsedStep: step },
    });
    return count === 1;
  }

  /** Marks a backup code used. False when it doesn't exist or was already used. */
  async useAdminBackupCode(adminId: string, codeHash: string): Promise<boolean> {
    const { count } = await this.prisma.systemAdminBackupCode.updateMany({
      where: { systemAdminId: adminId, codeHash, usedAt: null },
      data: { usedAt: new Date() },
    });
    return count === 1;
  }

  /**
   * Ends every admin token issued at `sessionVersion` (sign-out): raises session_version, which
   * SystemAdminGuard compares on every request. Conditional on the version, so a repeated sign-out with
   * the same token changes nothing. False when the version had already moved on.
   */
  async endAdminSessions(adminId: string, sessionVersion: number): Promise<boolean> {
    const { count } = await this.prisma.systemAdmin.updateMany({
      where: { id: adminId, sessionVersion },
      data: { sessionVersion: { increment: 1 } },
    });
    return count === 1;
  }

  countUnusedAdminBackupCodes(adminId: string): Promise<number> {
    return this.prisma.systemAdminBackupCode.count({ where: { systemAdminId: adminId, usedAt: null } });
  }
}
