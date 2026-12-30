import { Injectable } from '@nestjs/common';
import { AdminAuditAction, AdminAuditTargetType } from '../../../../common/enums';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { planAuditFields } from '../plan-audit-fields';

export interface CreatePlanInput {
  name: string;
  description?: string;
  priceMonthly: number;
  priceYearly?: number;
  memberLimit?: number;
  features: string[];
  isPopular?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

@Injectable()
export class CreatePlanUseCase {
  constructor(
    private readonly repo: AdminRepository,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(input: CreatePlanInput, actor: AdminActor) {
    return this.repo.createPlan(
      input,
      this.audit.inTransaction(actor, (plan) => ({
        action: AdminAuditAction.PLAN_CREATED,
        targetType: AdminAuditTargetType.SAAS_PLAN,
        targetId: plan.id,
        after: planAuditFields(plan),
      })),
    );
  }
}
