import type { Metadata } from 'next';
import Link from 'next/link';
import { PageContainer, PageHeader } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { RegisterMemberForm } from '@/components/members/register-member-form';
import type { MembershipPlan } from '@/types/api';

export const metadata: Metadata = { title: 'New member' };

export default async function NewMemberPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('members.create')) redirectWithoutAccess('/dashboard/members/new');

  const plans = await api
    .get<MembershipPlan[]>(`/gyms/${user.gymId}/plans`)
    .catch(() => [] as MembershipPlan[]);

  return (
    <PageContainer width="form">
      <PageHeader
        title="Register member"
        description="Add a member and choose their plan."
        back={{ href: '/dashboard/members', label: 'Members' }}
        linkAs={Link}
      />

      <div className="bg-surface border border-border rounded-xl p-6">
        <RegisterMemberForm gymId={user.gymId} plans={plans} />
      </div>
    </PageContainer>
  );
}
