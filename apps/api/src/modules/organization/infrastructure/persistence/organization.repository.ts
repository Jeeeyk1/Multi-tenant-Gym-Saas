import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { UserTokenType } from '../../../../common/enums';
import { inviteExpiresAt } from '../../../../common/auth/invite-expiry';
import { issueOneTimeToken } from '../../../../common/auth/token-hash';

@Injectable()
export class OrganizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findBySlug(slug: string) {
    return this.prisma.organization.findUnique({
      where: { slug: slug.toLowerCase() },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
        _count: { select: { gyms: true } },
      },
    });
  }

  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true },
    });
  }

  /**
   * Creates an organization, its owner user account, org membership, and invite token
   * in a single transaction. The caller emails the token; it never goes into a response.
   */
  async createWithOwner(input: {
    name: string;
    slug: string;
    ownerEmail: string;
    ownerFullName: string;
  }): Promise<{ organizationId: string; inviteToken: string }> {
    const inviteToken = issueOneTimeToken();
    const expiresAt = inviteExpiresAt();

    const result = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: input.name,
          slug: input.slug.toLowerCase(),
        },
        select: { id: true },
      });

      const user = await tx.user.create({
        data: {
          email: input.ownerEmail.toLowerCase(),
          fullName: input.ownerFullName,
        },
        select: { id: true },
      });

      await tx.organizationMember.create({
        data: {
          organizationId: org.id,
          userId: user.id,
          role: 'OWNER',
        },
      });

      await tx.userToken.create({
        data: {
          userId: user.id,
          tokenHash: inviteToken.hash,
          type: UserTokenType.INVITE,
          expiresAt,
        },
      });

      return { organizationId: org.id, userId: user.id };
    });

    return { organizationId: result.organizationId, inviteToken: inviteToken.raw };
  }
}
