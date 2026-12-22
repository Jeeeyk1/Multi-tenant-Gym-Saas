import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { getOr } from '@/lib/api';
import { BadgesClient } from '@/components/badges/badges-client';
import type { BadgeLadder, ExerciseMilestoneBadge, GymCustomBadge } from '@/types/api';
import { PageContainer, PageHeader } from '@gym-saas/ui';

export const metadata: Metadata = { title: 'Badges' };

export default async function BadgesPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('leaderboard.manage')) redirectWithoutAccess('/dashboard/badges');

  const [customBadges, milestoneBadges, ladders] = await Promise.all([
    getOr<GymCustomBadge[], null>(`/gyms/${user.gymId}/badges/custom`, null),
    getOr<ExerciseMilestoneBadge[]>(`/gyms/${user.gymId}/badges/milestone`, []),
    getOr<BadgeLadder[], null>(`/gyms/${user.gymId}/badges/ladders`, null),
  ]);

  return (
    <PageContainer width="form">
      <PageHeader title="Badges" description="Set the lift ladders members earn on the leaderboard, and create badges to award by hand." />

      <BadgesClient
        gymId={user.gymId}
        customBadges={customBadges}
        ladders={ladders}
        olderMilestones={milestoneBadges.filter((m) => m.tier === null && m.isActive)}
        canCreateBadges={user.permissions?.includes('badges.manage') ?? false}
      />
    </PageContainer>
  );
}
