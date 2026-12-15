import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageContainer, PageHeader } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { LeaderboardConfigClient } from '@/components/leaderboard/config-client';
import type { Exercise, LeaderboardConfigItem } from '@/types/api';

export const metadata: Metadata = { title: 'Leaderboard settings' };

export default async function LeaderboardConfigPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('leaderboard.manage')) redirect('/dashboard');

  const [allExercises, config] = await Promise.all([
    api.get<Exercise[]>(`/gyms/${user.gymId}/exercises`).catch(() => [] as Exercise[]),
    api.get<LeaderboardConfigItem[]>(`/gyms/${user.gymId}/leaderboard/config`).catch(() => [] as LeaderboardConfigItem[]),
  ]);

  return (
    <PageContainer width="form">
      <PageHeader
        title="Leaderboard config"
        description="Toggle which exercises appear on the leaderboard"
        back={{ href: '/dashboard/leaderboard', label: 'Leaderboard' }}
        linkAs={Link}
      />

      <LeaderboardConfigClient
        allExercises={allExercises}
        config={config}
        gymId={user.gymId}
      />
    </PageContainer>
  );
}
