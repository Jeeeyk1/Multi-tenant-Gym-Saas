import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cloudOfflineOutline, enterOutline, timeOutline } from 'ionicons/icons';
import { EmptyState, PageHeader, Pagination, StatusPill } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { CheckOutButton } from '@/components/dashboard/check-out-button';
import { RetryButton } from '@/components/dashboard/retry-button';
import { ListToolbar } from '@/components/tables/list-toolbar';
import type { StaffCheckIn, CheckInsPage } from '@/types/api';

export const metadata: Metadata = { title: 'Check-ins' };

const PAGE_SIZE = 25;
/** A check-in this long is probably a missed check-out, so it is flagged for staff. */
const LONG_STAY_MINUTES = 120;

const METHOD_LABELS: Record<string, string> = {
  MANUAL_STAFF: 'Front desk',
  QR_STAFF_SCAN: 'QR scan',
  QR_SELF_SCAN: 'Self scan',
  APP_SELF_CHECKIN: 'App',
};

// Values are the API's `days` window in the gym's local calendar; "" means all time.
const RANGE_FILTERS = [
  { value: '1', label: 'Today' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '', label: 'All time' },
];
const RANGE_VALUES = RANGE_FILTERS.map((r) => r.value).filter(Boolean);

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function minutesBetween(inIso: string, outIso?: string | null): number {
  const end = outIso ? new Date(outIso).getTime() : Date.now();
  return Math.floor((end - new Date(inIso).getTime()) / 60_000);
}

function formatMinutes(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

interface Props {
  searchParams: Promise<{ page?: string; search?: string; days?: string }>;
}

export default async function CheckInsPage({ searchParams }: Props) {
  const [user, params] = await Promise.all([getSessionUser(), searchParams]);
  if (!user) return null;
  if (!user.permissions.includes('checkins.manage')) redirect('/dashboard');

  const page = Math.max(1, parseInt(params.page ?? '1', 10) || 1);
  const search = params.search?.trim() ?? '';
  const days = RANGE_VALUES.includes(params.days ?? '') ? params.days! : '';

  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (search) query.set('search', search);
  if (days) query.set('days', days);

  // allSettled: a failing call shows an error in its own section instead of an empty list.
  const [activeRes, historyRes] = await Promise.allSettled([
    api.get<StaffCheckIn[]>(`/gyms/${user.gymId}/checkins/active`),
    api.get<CheckInsPage>(`/gyms/${user.gymId}/checkins?${query}`),
  ]);
  const active = activeRes.status === 'fulfilled' ? activeRes.value : null;
  const history = historyRes.status === 'fulfilled' ? historyRes.value : null;

  const filtered = Boolean(search || days);
  const hrefFor = (p: number) => {
    const q = new URLSearchParams();
    if (search) q.set('search', search);
    if (days) q.set('days', days);
    if (p > 1) q.set('page', String(p));
    const qs = q.toString();
    return qs ? `/dashboard/check-ins?${qs}` : '/dashboard/check-ins';
  };

  return (
    <div className="space-y-8 p-4 sm:p-8">
      <PageHeader
        title="Check-ins"
        description={active ? `${active.length} in the gym now` : undefined}
      />

      {/* In the gym now */}
      <section aria-labelledby="active-heading">
        <h2 id="active-heading" className="mb-3 text-eyebrow uppercase text-muted">
          In the gym now
        </h2>
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          {active === null ? (
            <EmptyState
              icon={cloudOfflineOutline}
              tone="error"
              title="Couldn't load who's in the gym"
              message="Check your connection and try again."
              action={<RetryButton />}
            />
          ) : active.length === 0 ? (
            <EmptyState icon={enterOutline} title="No one is checked in right now" message="Use Check in member at the top to add someone." />
          ) : (
            <ul className="divide-y divide-border">
              {active.map((c) => {
                const mins = minutesBetween(c.checkedInAt);
                const longStay = mins > LONG_STAY_MINUTES;
                return (
                  <li key={c.id} className="flex items-center gap-4 px-5 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10">
                      <span className="text-xs font-bold text-primary">{getInitials(c.member.user.fullName)}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link href={`/dashboard/members/${c.member.id}`} className="block truncate text-sm font-medium text-foreground hover:text-primary">
                        {c.member.user.fullName}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span className="font-mono">{c.member.membershipNumber}</span>
                        <span>{METHOD_LABELS[c.method] ?? c.method}</span>
                        {c.isOutOfHours && <StatusPill tone="warning">Out of hours</StatusPill>}
                        {longStay && <StatusPill tone="warning">Over 2 hours, missed check-out?</StatusPill>}
                      </div>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className={cn('tabular text-sm font-semibold', longStay ? 'text-warning' : 'text-foreground')}>{formatMinutes(mins)}</p>
                      <p className="text-xs text-muted">since {formatTime(c.checkedInAt)}</p>
                    </div>
                    <CheckOutButton gymId={user.gymId} checkinId={c.id} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* History */}
      <section aria-labelledby="history-heading" className="space-y-4">
        <h2 id="history-heading" className="text-eyebrow uppercase text-muted">
          History
        </h2>
        <ListToolbar
          searchLabel="Search by member name or number"
          statuses={RANGE_FILTERS}
          filterParam="days"
          filterLabel="Date range"
        />

        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          {history === null ? (
            <EmptyState
              icon={cloudOfflineOutline}
              tone="error"
              title="Couldn't load check-in history"
              message="Check your connection and try again."
              action={<RetryButton />}
            />
          ) : history.data.length === 0 ? (
            <EmptyState
              icon={timeOutline}
              title={filtered ? 'No check-ins match' : 'No check-ins yet'}
              message={filtered ? 'Try another name or a longer date range.' : 'Visits appear here once members check in.'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-background text-left text-eyebrow uppercase text-muted">
                    <th className="px-5 py-3 font-semibold">Member</th>
                    <th className="px-5 py-3 font-semibold">Method</th>
                    <th className="px-5 py-3 font-semibold">Checked in</th>
                    <th className="px-5 py-3 font-semibold">Duration</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.map((c) => (
                    <tr key={c.id} className="border-b border-border transition-colors last:border-0 hover:bg-hover">
                      <td className="px-5 py-3">
                        <Link href={`/dashboard/members/${c.member.id}`} className="font-medium text-foreground hover:text-primary">
                          {c.member.user.fullName}
                        </Link>
                        <p className="font-mono text-xs text-muted">
                          {c.member.membershipNumber}
                          {c.isOutOfHours && <span className="ml-2 font-sans text-warning">· out of hours</span>}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-muted">{METHOD_LABELS[c.method] ?? c.method}</td>
                      <td className="tabular whitespace-nowrap px-5 py-3 text-muted">{formatDateTime(c.checkedInAt)}</td>
                      <td className="tabular px-5 py-3 text-muted">{formatMinutes(minutesBetween(c.checkedInAt, c.checkedOutAt))}</td>
                      <td className="px-5 py-3">
                        {c.checkedOutAt ? (
                          <StatusPill tone="neutral">{c.isAutoCheckout ? 'Auto check-out' : 'Checked out'}</StatusPill>
                        ) : (
                          <StatusPill tone="success">In the gym</StatusPill>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {history && history.meta.total > 0 ? (
          <Pagination
            page={page}
            pages={history.meta.totalPages}
            total={history.meta.total}
            pageSize={PAGE_SIZE}
            hrefFor={hrefFor}
            linkAs={Link}
            noun="check-ins"
          />
        ) : null}
      </section>
    </div>
  );
}
