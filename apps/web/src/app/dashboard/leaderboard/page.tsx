import type { Metadata } from 'next';
import Link from 'next/link';
import { trophyOutline } from 'ionicons/icons';
import { EmptyState, PageContainer, PageHeader, buttonClasses } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { getOr } from '@/lib/api';
import { BadgeStack } from '@/components/badges/badge-stack';
import { equippedByUser } from '@/components/badges/equipped';
import type { EquippedBadgeRow, LeaderboardExerciseResult } from '@/types/api';
import { enumLabel, formatShortDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'Leaderboard' };

function CategoryBadge({ category }: { category: string }) {
  const colors: Record<string, string> = {
    CHEST: 'bg-hover text-muted-foreground',
    BACK: 'bg-hover text-muted-foreground',
    LEGS: 'bg-hover text-muted-foreground',
    SHOULDERS: 'bg-hover text-muted-foreground',
    ARMS: 'bg-hover text-muted-foreground',
  };
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-pill ${colors[category] ?? 'bg-hover text-muted-foreground'}`}>
      {enumLabel(category)}
    </span>
  );
}

export default async function LeaderboardPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('leaderboard.view')) redirectWithoutAccess('/dashboard/leaderboard');

  const [leaderboard, equippedRows, pendingCount] = await Promise.all([
    getOr<LeaderboardExerciseResult[], null>(`/gyms/${user.gymId}/leaderboard`, null),
    getOr<EquippedBadgeRow[]>(`/gyms/${user.gymId}/badges/equipped`, []),
    getOr<unknown[]>(`/gyms/${user.gymId}/leaderboard/submissions/pending`, []).then((r) =>
      Array.isArray(r) ? r.length : 0,
    ),
  ]);
  const equipped = equippedByUser(equippedRows);

  return (
    <PageContainer>
      <PageHeader
        title="Leaderboard"
        description="Best lifts, ranked by estimated one-rep max."
        actions={
          <>
            {pendingCount > 0 && (
              <Link
                href="/dashboard/leaderboard/pending"
                className="flex h-control items-center gap-2 px-4 text-sm bg-warning-bg border border-warning/30 text-warning font-semibold rounded-md hover:bg-warning-solid/20 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <span className="w-5 h-5 rounded-full bg-warning text-warning-bg text-xs font-bold flex items-center justify-center">
                  {pendingCount}
                </span>
                Pending approvals
              </Link>
            )}
            <Link href="/dashboard/leaderboard/config" className={buttonClasses('secondary', 'md')}>
              Choose lifts
            </Link>
          </>
        }
      />

      {leaderboard === null ? (
        <div className="bg-surface border border-border rounded-xl p-12 text-center">
          <p className="text-sm text-muted-foreground">Could not load the leaderboard. Refresh to try again.</p>
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl">
          <EmptyState
            icon={trophyOutline}
            title="No lifts on the leaderboard yet"
            message="Choose the lifts members compete on."
            action={
              <Link href="/dashboard/leaderboard/config" className={buttonClasses('secondary', 'sm')}>
                Choose lifts
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid gap-6">
          {leaderboard.map(({ exercise, entries }) => (
            <div key={exercise.id} className="bg-surface border border-border rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                <div className="flex items-center gap-3">
                  <h2 className="font-semibold text-foreground text-base">{exercise.name}</h2>
                  <CategoryBadge category={exercise.category} />
                </div>
                <Link
                  href={`/dashboard/leaderboard/${exercise.id}`}
                  className="text-xs text-muted-foreground hover:text-primary transition"
                >
                  Full list →
                </Link>
              </div>

              {entries.length === 0 ? (
                <p className="px-5 py-6 text-sm text-muted-foreground">No approved PRs yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full whitespace-nowrap text-sm">
                    <thead>
                      <tr className="bg-background/40">
                        <th className="text-left px-5 py-2.5 text-xs font-semibold text-muted-foreground w-12">Rank</th>
                        <th className="text-left px-5 py-2.5 text-xs font-semibold text-muted-foreground">Athlete</th>
                        <th className="text-right px-5 py-2.5 text-xs font-semibold text-muted-foreground">Est. 1RM</th>
                        <th className="text-right px-5 py-2.5 text-xs font-semibold text-muted-foreground">Lifted</th>
                        <th className="text-right px-5 py-2.5 text-xs font-semibold text-muted-foreground">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {entries.map((entry) => (
                        <tr key={entry.id} className="hover:bg-hover transition">
                          <td className="px-5 py-3 text-center">
                            {entry.rank === 1 ? (
                              <span className="font-bold text-base">🥇</span>
                            ) : entry.rank === 2 ? (
                              <span className="font-bold text-base">🥈</span>
                            ) : entry.rank === 3 ? (
                              <span className="font-bold text-base">🥉</span>
                            ) : (
                              <span className="text-muted-foreground font-mono text-xs">#{entry.rank}</span>
                            )}
                          </td>
                          <td className="px-5 py-3 font-medium text-foreground">
                            <span className="inline-flex items-center gap-2">
                              {entry.member.user.fullName}
                              <BadgeStack badges={equipped[entry.member.user.id] ?? []} />
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right font-bold text-primary">
                            {Number(entry.estimated1rm).toFixed(1)} kg
                          </td>
                          <td className="px-5 py-3 text-right text-muted-foreground">
                            {Number(entry.weightKg)} kg × {entry.reps}
                          </td>
                          <td className="px-5 py-3 text-right text-muted-foreground text-xs">
                            {formatShortDate(entry.submittedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
