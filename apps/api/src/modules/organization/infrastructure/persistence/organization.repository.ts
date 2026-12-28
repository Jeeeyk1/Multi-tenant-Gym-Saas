import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { UserTokenType } from '../../../../common/enums';
import { inviteExpiresAt } from '../../../../common/auth/invite-expiry';
import { issueOneTimeToken } from '../../../../common/auth/token-hash';
import { normalizeEmail } from '../../../../common/dto/normalize-email';

/** What the org portal shows about an organization. */
const ORG_DETAIL_SELECT = {
  id: true,
  name: true,
  slug: true,
  status: true,
  createdAt: true,
  _count: { select: { gyms: true } },
} as const;

@Injectable()
export class OrganizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findBySlug(slug: string) {
    return this.prisma.organization.findUnique({ where: { slug: slug.toLowerCase() }, select: ORG_DETAIL_SELECT });
  }

  findById(id: string) {
    return this.prisma.organization.findUnique({ where: { id }, select: ORG_DETAIL_SELECT });
  }

  findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { id: true },
    });
  }

  /**
   * Creates an organization, its owner user account, org membership, and invite token
   * in a single transaction (with `audit`, when given). The caller emails the token; it never goes into a response.
   */
  async createWithOwner(
    input: {
      name: string;
      slug: string;
      ownerEmail: string;
      ownerFullName: string;
    },
    audit?: (tx: Prisma.TransactionClient, organizationId: string) => Promise<void>,
  ): Promise<{ organizationId: string; inviteToken: string }> {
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
          email: normalizeEmail(input.ownerEmail),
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

      await audit?.(tx, org.id);
      return { organizationId: org.id, userId: user.id };
    });

    return { organizationId: result.organizationId, inviteToken: inviteToken.raw };
  }
}
