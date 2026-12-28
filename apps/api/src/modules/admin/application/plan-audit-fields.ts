import type { AdminAuditDetails } from '../../admin-audit/application/services/admin-audit.service';

interface PlanFields {
  name: string;
  priceMonthly: { toString(): string } | number;
  priceYearly: { toString(): string } | number | null;
  memberLimit: number | null;
  isPopular: boolean;
  isActive: boolean;
  sortOrder: number;
}

/** A landing-page plan's fields as the admin audit trail records them (prices as decimal strings). */
export function planAuditFields(plan: PlanFields): AdminAuditDetails {
  return {
    name: plan.name,
    priceMonthly: plan.priceMonthly.toString(),
    priceYearly: plan.priceYearly === null ? null : plan.priceYearly.toString(),
    memberLimit: plan.memberLimit,
    isPopular: plan.isPopular,
    isActive: plan.isActive,
    sortOrder: plan.sortOrder,
  };
}
