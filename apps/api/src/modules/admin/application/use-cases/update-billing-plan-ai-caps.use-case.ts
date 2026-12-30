import { Injectable, Logger } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { AdminAuditAction, AdminAuditTargetType, AdminErrorCode } from '../../../../common/enums';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';

const MICROS_PER_USD = 1_000_000;

/** Sets a billing plan's monthly AI allowances per gym (staff assistant, members' AI). */
@Injectable()
export class UpdateBillingPlanAiCapsUseCase {
  private readonly logger = new Logger(UpdateBillingPlanAiCapsUseCase.name);

  constructor(
    private readonly repo: AdminRepository,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(planId: string, input: { assistantAiCapUsd: number; memberAiCapUsd: number }, actor: AdminActor) {
    const plan = await this.repo.findBillingPlan(planId);
    if (!plan) throw new NotFoundError('Billing plan not found', AdminErrorCode.PLAN_NOT_FOUND);

    const updated = await this.repo.updateBillingPlanAiCaps(
      planId,
      {
        assistantAiCapUsdMicros: Math.round(input.assistantAiCapUsd * MICROS_PER_USD),
        memberAiCapUsdMicros: Math.round(input.memberAiCapUsd * MICROS_PER_USD),
      },
      this.audit.inTransaction(actor, (after) => ({
        action: AdminAuditAction.BILLING_PLAN_AI_CAPS_CHANGED,
        targetType: AdminAuditTargetType.BILLING_PLAN,
        targetId: planId,
        before: {
          assistantAiCapUsdMicros: plan.assistantAiCapUsdMicros,
          memberAiCapUsdMicros: plan.memberAiCapUsdMicros,
        },
        after: {
          assistantAiCapUsdMicros: after.assistantAiCapUsdMicros,
          memberAiCapUsdMicros: after.memberAiCapUsdMicros,
        },
      })),
    );
    this.logger.log(
      `billing plan AI caps changed plan=${planId} tier=${updated.tier} ` +
        `assistantMicros=${plan.assistantAiCapUsdMicros}->${updated.assistantAiCapUsdMicros} ` +
        `memberMicros=${plan.memberAiCapUsdMicros}->${updated.memberAiCapUsdMicros} by=${actor.adminId}`,
    );
    return updated;
  }
}
