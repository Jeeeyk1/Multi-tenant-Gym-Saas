import type { AdminAuditDetails } from '../../admin-audit/application/services/admin-audit.service';

interface PlanFields {
  priceMonthly: { toString(): string } | number;
  priceYearly: { toString(): string } | number | null;
  memberLimit: number | null;
  isPopular: boolean;
  isActive: boolean;
  sortOrder: number;
}

/**
 * A landing-page plan's fields as the admin audit trail records them (prices as decimal strings). No name: entries
 * hold ids, statuses, dates and amounts only; `changedFields` still says when the name changed.
 */
export function planAuditFields(plan: PlanFields): AdminAuditDetails {
  return {
    priceMonthly: plan.priceMonthly.toString(),
    priceYearly: plan.priceYearly === null ? null : plan.priceYearly.toString(),
    memberLimit: plan.memberLimit,
    isPopular: plan.isPopular,
    isActive: plan.isActive,
    sortOrder: plan.sortOrder,
  };
}
