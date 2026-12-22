import type { Metadata } from 'next';
import Link from 'next/link';
import { PageContainer, PageHeader } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { PendingClient } from '@/components/leaderboard/pending-client';
import type { PrSubmission } from '@/types/api';

export const metadata: Metadata = { title: 'Pending lifts' };

export default async function PendingApprovalsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('leaderboard.review')) redirectWithoutAccess('/dashboard/leaderboard/pending');

  const submissions = await api
    .get<PrSubmission[]>(`/gyms/${user.gymId}/leaderboard/submissions/pending`)
    .catch(() => [] as PrSubmission[]);

  return (
    <PageContainer>
      <PageHeader
        title="Pending approvals"
        description={`${submissions.length} submission${submissions.length !== 1 ? 's' : ''} awaiting review`}
        back={{ href: '/dashboard/leaderboard', label: 'Leaderboard' }}
        linkAs={Link}
      />

      <PendingClient submissions={submissions} gymId={user.gymId} />
    </PageContainer>
  );
}
