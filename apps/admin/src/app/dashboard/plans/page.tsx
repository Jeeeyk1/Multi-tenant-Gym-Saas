import type { Metadata } from 'next';
import { load } from '@/lib/api';
import { LoadError } from '@/components/states/load-error';
import { PlansClient, type SaasPlan } from './plans-client';
import { AiAllowances, type BillingPlanCaps } from './ai-allowances';

export const metadata: Metadata = { title: 'Plans' };

export default async function PlansPage() {
  const [plans, billingPlans] = await Promise.all([
    load<SaasPlan[]>('/v1/admin/plans'),
    load<BillingPlanCaps[]>('/v1/admin/billing-plans'),
  ]);

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-[13px] text-muted-foreground">FitOps</p>
          <h1 className="text-xl font-semibold text-foreground">Subscription plans</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage FitOps pricing tiers shown on the landing page
          </p>
        </div>
      </div>

      {plans.failure ? (
        <div className="mb-6 rounded-xl border border-border bg-surface">
          <LoadError what="subscription plans" failure={plans.failure} />
        </div>
      ) : (
        <PlansClient initialPlans={plans.data} />
      )}
      {billingPlans.failure ? (
        <div className="rounded-xl border border-border bg-surface">
          <LoadError what="AI allowances" failure={billingPlans.failure} />
        </div>
      ) : (
        <AiAllowances plans={billingPlans.data} />
      )}
    </div>
  );
}
