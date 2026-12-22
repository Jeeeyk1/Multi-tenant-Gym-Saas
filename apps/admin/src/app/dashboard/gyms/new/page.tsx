import type { Metadata } from 'next';
import { load } from '@/lib/api';
import { isUuid } from '@/lib/admin-route';
import { LoadError } from '@/components/states/load-error';
import { NewGymForm } from './new-gym-form';

export const metadata: Metadata = { title: 'Invite gym' };

interface BillingPlan {
  id: string;
  name: string;
  tier: string;
  priceMonthly: number;
  priceYearly: number | null;
}

interface SignupRequest {
  id: string;
  gymName: string;
  ownerName: string;
  email: string;
  planInterest: string | null;
}

export default async function NewGymPage({
  searchParams,
}: {
  searchParams: Promise<{ leadId?: string }>;
}) {
  const { leadId } = await searchParams;

  const validLeadId = leadId && isUuid(leadId) ? leadId : undefined;

  const [plans, lead] = await Promise.all([
    load<BillingPlan[]>('/v1/admin/billing-plans'),
    validLeadId ? load<SignupRequest>(`/v1/admin/signup-requests/${validLeadId}`) : null,
  ]);

  if (plans.failure) {
    return (
      <div className="p-4 sm:p-8 max-w-lg">
        <div className="rounded-xl border border-border bg-surface">
          <LoadError what="billing plans" failure={plans.failure} />
        </div>
      </div>
    );
  }

  // The lead only pre-fills the form: without it the gym can still be created.
  return <NewGymForm plans={plans.data} leadId={lead?.data ? validLeadId : undefined} lead={lead?.data ?? null} />;
}
