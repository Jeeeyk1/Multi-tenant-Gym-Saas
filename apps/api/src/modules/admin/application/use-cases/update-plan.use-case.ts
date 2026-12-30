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

/** Prices come back as Prisma Decimals and features as arrays, so compare by value, not reference. */
function sameValue(before: unknown, after: unknown): boolean {
  if (typeof after === 'number') return before !== null && before !== undefined && Number(before) === after;
  return JSON.stringify(before ?? null) === JSON.stringify(after ?? null);
}

/** The fields this edit actually changes: the console sends the whole form, not just what was edited. */
function changedFields(before: Record<string, unknown>, input: UpdatePlanInput): string[] {
  return (Object.keys(input) as (keyof UpdatePlanInput)[])
    .filter((key) => input[key] !== undefined && !sameValue(before[key], input[key]))
    .sort();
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
        after: { ...planAuditFields(updated), changedFields: changedFields(before as unknown as Record<string, unknown>, input) },
      })),
    );
  }
}
