import { Injectable, Logger } from '@nestjs/common';
import { ConflictError } from '../../../../common/errors';
import { EmailService } from '../../../../common/email/email.service';
import { OrganizationRepository } from '../../infrastructure/persistence/organization.repository';
import { AdminAuditAction, AdminAuditTargetType } from '../../../../common/enums';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

export interface CreateOrganizationInput {
  name: string;
  slug: string;
  ownerEmail: string;
  ownerFullName: string;
}

export interface CreateOrganizationResult {
  organizationId: string;
  /** False when the email provider refused the invite; the organisation is created either way. */
  emailSent: boolean;
}

@Injectable()
export class CreateOrganizationUseCase {
  private readonly logger = new Logger(CreateOrganizationUseCase.name);

  constructor(
    private readonly repo: OrganizationRepository,
    private readonly email: EmailService,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(input: CreateOrganizationInput, actor: AdminActor): Promise<CreateOrganizationResult> {
    const slugTaken = await this.repo.findBySlug(input.slug);
    if (slugTaken) {
      throw new ConflictError(
        `Organization slug '${input.slug}' is already taken`,
        'ORG_SLUG_TAKEN',
      );
    }

    const emailTaken = await this.repo.findUserByEmail(input.ownerEmail);
    if (emailTaken) {
      throw new ConflictError(
        'An account with this email already exists',
        'EMAIL_TAKEN',
      );
    }

    const { organizationId, inviteToken } = await this.repo.createWithOwner(input, (tx, id) =>
      this.audit.record(
        actor,
        {
          action: AdminAuditAction.ORGANIZATION_CREATED,
          targetType: AdminAuditTargetType.ORGANIZATION,
          targetId: id,
          after: { slug: input.slug.toLowerCase() },
        },
        tx,
      ),
    );
    const emailSent = await this.email.sendOrgOwnerInvite({
      to: input.ownerEmail.toLowerCase(),
      fullName: input.ownerFullName,
      organizationName: input.name,
      token: inviteToken,
    });
    if (!emailSent) this.logger.warn(`org owner invite email not sent org=${organizationId}`);

    return { organizationId, emailSent };
  }
}
