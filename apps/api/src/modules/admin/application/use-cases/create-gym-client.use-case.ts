import { Injectable, Logger } from '@nestjs/common';
import { EmailService } from '../../../../common/email/email.service';
import { ConflictError, NotFoundError } from '../../../../common/errors';
import { AdminAuditAction, AdminAuditTargetType, BillingCycle } from '../../../../common/enums';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';

export interface CreateGymClientInput {
  gymName: string;
  gymCode: string;
  ownerEmail: string;
  ownerFullName: string;
  planId: string;
  billingCycle?: BillingCycle;
  /** When set, provision as a free trial for this many days instead of pay-first. */
  trialDays?: number;
}

/** "Iron Temple's  Gym" → "iron-temples-gym". Empty when the name has no letters or digits. */
function slugFromName(name: string): string {
  // Split and join rather than trimming hyphens with a regex, which is linear on any input.
  return name
    .toLowerCase()
    .replace(/['\u2019]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join('-');
}

@Injectable()
export class CreateGymClientUseCase {
  private readonly logger = new Logger(CreateGymClientUseCase.name);

  constructor(
    private readonly repo: AdminRepository,
    private readonly email: EmailService,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(input: CreateGymClientInput, actor: AdminActor): Promise<{ gymId: string; orgId: string; emailSent: boolean }> {
    const codeTaken = await this.repo.findGymByCode(input.gymCode);
    if (codeTaken) throw new ConflictError(`Gym code '${input.gymCode}' is already taken`, 'GYM_CODE_TAKEN');

    const emailTaken = await this.repo.findUserByEmail(input.ownerEmail);
    if (emailTaken) throw new ConflictError('An account with this email already exists', 'EMAIL_TAKEN');

    const plan = await this.repo.findPlanById(input.planId);
    // A retired plan is not offered to new gyms, so it reads as not found.
    if (!plan || !plan.isActive) throw new NotFoundError('Plan not found', 'PLAN_NOT_FOUND');

    const orgSlug = slugFromName(input.gymName) || input.gymCode.toLowerCase();
    let slug = orgSlug;
    let attempt = 0;
    while (await this.repo.findOrgBySlug(slug)) {
      attempt++;
      slug = `${orgSlug}-${attempt}`;
    }

    const billingCycle = input.billingCycle ?? BillingCycle.MONTHLY;
    const result = await this.repo.createGymClient({
      orgName: input.gymName,
      orgSlug: slug,
      gymName: input.gymName,
      gymCode: input.gymCode,
      ownerEmail: input.ownerEmail,
      ownerFullName: input.ownerFullName,
      planId: input.planId,
      billingCycle,
      trialDays: input.trialDays,
    }, (tx, created) =>
      this.audit.record(
        actor,
        {
          action: AdminAuditAction.GYM_CREATED,
          targetType: AdminAuditTargetType.GYM,
          targetId: created.gymId,
          after: {
            organizationId: created.orgId,
            gymCode: input.gymCode.toUpperCase(),
            planId: input.planId,
            billingCycle,
            trialDays: input.trialDays ?? null,
          },
        },
        tx,
      ),
    );

    const emailSent = await this.email.sendOwnerInvite({
      to: input.ownerEmail,
      fullName: input.ownerFullName,
      gymName: input.gymName,
      gymCode: input.gymCode.toUpperCase(),
      token: result.inviteToken,
    });
    if (!emailSent) this.logger.warn(`owner invite email not sent gym=${result.gymId}`);

    // The token only travels by email.
    return { gymId: result.gymId, orgId: result.orgId, emailSent };
  }
}
