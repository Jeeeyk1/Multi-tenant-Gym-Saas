import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { PlansClient } from '@/components/plans/plans-client';
import type { MembershipPlan } from '@/types/api';
import { PageContainer } from '@gym-saas/ui';

export const metadata: Metadata = { title: 'Plans' };

export default async function PlansPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('plans.view')) redirect('/dashboard');

  const plans = await api
    .get<MembershipPlan[]>(`/gyms/${user.gymId}/plans`)
    .catch(() => [] as MembershipPlan[]);

  return (
    <PageContainer>
      <PlansClient gymId={user.gymId} plans={plans} />
    </PageContainer>
  );
}
