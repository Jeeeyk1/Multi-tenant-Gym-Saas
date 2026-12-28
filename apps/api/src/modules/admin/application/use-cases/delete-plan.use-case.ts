import { Injectable } from '@nestjs/common';
import { AdminAuditAction, AdminAuditTargetType, AdminErrorCode } from '../../../../common/enums';
import { NotFoundError } from '../../../../common/errors';
import { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import { AdminAuditService } from '../../../admin-audit/application/services/admin-audit.service';
import type { AdminActor } from '../../../admin-audit/application/admin-actor';
import { planAuditFields } from '../plan-audit-fields';

@Injectable()
export class DeletePlanUseCase {
  constructor(
    private readonly repo: AdminRepository,
    private readonly audit: AdminAuditService,
  ) {}

  /** Deleting a plan that is already gone answers 404 PLAN_NOT_FOUND. */
  async execute(id: string, actor: AdminActor): Promise<void> {
    const before = await this.repo.findPlan(id);
    if (!before) throw new NotFoundError('Plan not found', AdminErrorCode.PLAN_NOT_FOUND);
    await this.repo.deletePlan(
      id,
      this.audit.inTransaction(actor, {
        action: AdminAuditAction.PLAN_DELETED,
        targetType: AdminAuditTargetType.SAAS_PLAN,
        targetId: id,
        before: planAuditFields(before),
      }),
    );
  }
}
