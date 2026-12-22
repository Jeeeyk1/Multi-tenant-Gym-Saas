import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { calendarOutline, cloudOfflineOutline, receiptOutline } from 'ionicons/icons';
import { RenewalDueRange } from '@gym-saas/contracts';
import { EmptyState, PageContainer, PageHeader, Pagination } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { RetryButton } from '@/components/dashboard/retry-button';
import { RenewalsTabs, type RenewalsTab } from '@/components/renewals/renewals-tabs';
import { DueRangeFilter } from '@/components/renewals/due-range-filter';
import { DueList } from '@/components/renewals/due-list';
import { HistoryList } from '@/components/renewals/history-list';
import { pageFromParam, redirectPastLastPage } from '@/lib/pagination';
import type { GymRenewal, MembershipPlan, RenewalsDuePage } from '@/types/api';

export const metadata: Metadata = { title: 'Renewals' };

const DUE_PAGE_SIZE = 25;
const HISTORY_LIMIT = 100;

const DUE_RANGE_VALUES = Object.values(RenewalDueRange);

const DUE_EMPTY: Record<RenewalDueRange, { title: string; message: string }> = {
  [RenewalDueRange.ALL]: {
    title: 'Nobody is due',
    message: 'No memberships end in the next 14 days, and none ended in the last 30.',
  },
  [RenewalDueRange.NEXT_7_DAYS]: { title: 'Nothing ends this week', message: 'No memberships end in the next 7 days.' },
  [RenewalDueRange.NEXT_14_DAYS]: { title: 'Nothing ends soon', message: 'No memberships end in the next 14 days.' },
  [RenewalDueRange.EXPIRED]: { title: 'No recent expiries', message: 'No memberships ended in the last 30 days.' },
};

function isDueRange(value: string | undefined): value is RenewalDueRange {
  return DUE_RANGE_VALUES.some((range) => range === value);
}

interface Props {
  searchParams: Promise<{ tab?: string; range?: string; page?: string }>;
}

export default async function RenewalsPage({ searchParams }: Props) {
  const [user, params] = await Promise.all([getSessionUser(), searchParams]);
  if (!user) return null;
  if (!user.permissions.includes('members.renew')) redirect('/dashboard');

  const tab: RenewalsTab = params.tab === 'history' ? 'history' : 'due';

  return (
    <PageContainer>
      <PageHeader title="Renewals" description="Follow up on memberships that are ending, and see past payments." />
      <RenewalsTabs current={tab} />
      {tab === 'due' ? (
        <DueTab
          gymId={user.gymId}
          range={isDueRange(params.range) ? params.range : RenewalDueRange.ALL}
          page={pageFromParam(params.page)}
        />
      ) : (
        <HistoryTab gymId={user.gymId} />
      )}
    </PageContainer>
  );
}

async function DueTab({ gymId, range, page }: { gymId: string; range: RenewalDueRange; page: number }) {
  const query = new URLSearchParams({ range, page: String(page), limit: String(DUE_PAGE_SIZE) });
  const [due, plans] = await Promise.all([
    api.get<RenewalsDuePage>(`/gyms/${gymId}/members/renewals-due?${query}`).catch(() => null),
    api.get<MembershipPlan[]>(`/gyms/${gymId}/plans`).catch(() => [] as MembershipPlan[]),
  ]);

  const hrefFor = (p: number) => {
    const q = new URLSearchParams();
    if (range !== RenewalDueRange.ALL) q.set('range', range);
    if (p > 1) q.set('page', String(p));
    const qs = q.toString();
    return qs ? `/dashboard/renewals?${qs}` : '/dashboard/renewals';
  };
  redirectPastLastPage(page, due?.meta, hrefFor);

  return (
    <>
      <DueRangeFilter value={range} />
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {!due ? (
          <EmptyState
            icon={cloudOfflineOutline}
            tone="error"
            title="Couldn't load renewals due"
            message="Check your connection and try again."
            action={<RetryButton />}
          />
        ) : due.data.length === 0 ? (
          <EmptyState icon={calendarOutline} title={DUE_EMPTY[range].title} message={DUE_EMPTY[range].message} />
        ) : (
          // The page already requires members.renew, which the Renew button needs.
          <DueList members={due.data} today={due.today} plans={plans} canRenew />
        )}
      </div>
      {due && due.meta.total > 0 ? (
        <Pagination
          page={page}
          pages={due.meta.totalPages}
          total={due.meta.total}
          pageSize={DUE_PAGE_SIZE}
          hrefFor={hrefFor}
          linkAs={Link}
          noun={{ one: 'membership', other: 'memberships' }}
        />
      ) : null}
    </>
  );
}

async function HistoryTab({ gymId }: { gymId: string }) {
  const renewals = await api.get<GymRenewal[]>(`/gyms/${gymId}/renewals?limit=${HISTORY_LIMIT}`).catch(() => null);

  return (
    <>
      {renewals && renewals.length > 0 ? (
        <p className="text-sm text-muted">
          The latest {renewals.length} {renewals.length === 1 ? 'renewal' : 'renewals'}, newest first.
        </p>
      ) : null}
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {!renewals ? (
          <EmptyState
            icon={cloudOfflineOutline}
            tone="error"
            title="Couldn't load renewals"
            message="Check your connection and try again."
            action={<RetryButton />}
          />
        ) : renewals.length === 0 ? (
          <EmptyState icon={receiptOutline} title="No renewals recorded yet" message="Renewals from the Due tab and member pages appear here." />
        ) : (
          <HistoryList renewals={renewals} />
        )}
      </div>
    </>
  );
}
