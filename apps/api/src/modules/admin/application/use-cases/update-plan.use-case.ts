import { Injectable } from '@nestjs/common';
import { AdminAuditAction, AdminAuditTargetType, AdminErrorCode } from '../../../../common/enums';
import { NotFoundError } from '../../../../common/errors';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { planAuditFields } from '../plan-audit-fields';

export interface UpdatePlanInput {
  name?: string;
  description?: string;
  priceMonthly?: number;
  priceYearly?: number;
  memberLimit?: number;
  features?: string[];
  isPopular?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

@Injectable()
export class UpdatePlanUseCase {
  constructor(
    private readonly repo: AdminRepository,
    private readonly audit: AdminAuditService,
  ) {}

  async execute(id: string, input: UpdatePlanInput, actor: AdminActor) {
    const before = await this.repo.findPlan(id);
    if (!before) throw new NotFoundError('Plan not found', AdminErrorCode.PLAN_NOT_FOUND);
    return this.repo.updatePlan(
      id,
      input,
      this.audit.inTransaction(actor, (updated) => ({
        action: AdminAuditAction.PLAN_UPDATED,
        targetType: AdminAuditTargetType.SAAS_PLAN,
        targetId: id,
        before: planAuditFields(before),
        after: { ...planAuditFields(updated), changedFields: Object.keys(input).sort() },
      })),
    );
  }
}
