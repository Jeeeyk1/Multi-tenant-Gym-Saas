import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { PlansClient } from '@/components/plans/plans-client';
import type { MembershipPlan } from '@/types/api';
import { PageContainer } from '@gym-saas/ui';

export const metadata: Metadata = { title: 'Plans' };

export default async function PlansPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('plans.view')) redirectWithoutAccess('/dashboard/plans');

  const plans = await api
    .get<MembershipPlan[]>(`/gyms/${user.gymId}/plans`)
    .catch(() => [] as MembershipPlan[]);

  return (
    <PageContainer>
      {/* The API needs gym.settings to create or change a plan. */}
      <PlansClient gymId={user.gymId} plans={plans} canManage={user.permissions.includes('gym.settings')} />
    </PageContainer>
  );
}
