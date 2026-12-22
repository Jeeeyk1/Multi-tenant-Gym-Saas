import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cloudOfflineOutline, enterOutline, timeOutline } from 'ionicons/icons';
import { EmptyState, PageContainer, PageHeader, Pagination, StatusPill } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { CheckInRowActions } from '@/components/dashboard/check-in-row-actions';
import { RetryButton } from '@/components/dashboard/retry-button';
import { ListToolbar } from '@/components/tables/list-toolbar';
import type { StaffCheckIn, CheckInsPage } from '@/types/api';

export const metadata: Metadata = { title: 'Check-ins' };

const PAGE_SIZE = 25;
/** A check-in this long is probably a missed check-out, so it is flagged for staff. */
const LONG_STAY_MINUTES = 120;

const METHOD_LABELS: Record<string, string> = {
  MANUAL_STAFF: 'Staff',
  QR_STAFF_SCAN: 'QR scan',
  QR_SELF_SCAN: 'QR self-scan',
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

// Header and rows share one template so the columns line up.
const ACTIVE_COLUMNS =
  'grid-cols-[2.25rem_minmax(0,1fr)_auto] sm:grid-cols-[2.25rem_minmax(0,1fr)_6.5rem_5.5rem_4.5rem_2rem]';
/** The name's link covers the whole row, so the row is the touch target. */
const ROW_LINK =
  'block truncate text-sm font-medium text-foreground transition after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-focus-ring';
const HISTORY_COLUMNS =
  'grid-cols-[2.25rem_minmax(0,1fr)_auto] sm:grid-cols-[2.25rem_minmax(0,1fr)_6.5rem_8.5rem_4.5rem_8.5rem]';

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
    <PageContainer className="space-y-8">
      <PageHeader title="Check-ins" description={active ? `${active.length} in the gym now` : undefined} />

      {/* In the gym now */}
      <section aria-labelledby="active-heading">
        <h2 id="active-heading" className="mb-3 text-xs font-semibold text-muted-foreground">
          In the gym now{active ? ` (${active.length})` : ''}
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
            <>
              <div className={cn('hidden gap-4 border-b border-border px-5 py-3 sm:grid', ACTIVE_COLUMNS)}>
                <div />
                {['Member', 'Method', 'Checked in', 'Duration', ''].map((h) => (
                  <p key={h} className="text-xs font-semibold text-muted-foreground">
                    {h}
                  </p>
                ))}
              </div>
              <ul className="divide-y divide-border">
                {active.map((c) => {
                  const mins = minutesBetween(c.checkedInAt);
                  const longStay = mins > LONG_STAY_MINUTES;
                  return (
                    <li key={c.id} className={cn('relative grid items-center gap-4 px-5 py-3 transition-colors hover:bg-hover', ACTIVE_COLUMNS)}>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                        <span className="text-xs font-semibold text-primary">{getInitials(c.member.user.fullName)}</span>
                      </div>
                      <div className="min-w-0">
                        <Link href={`/dashboard/members/${c.member.id}`} className={ROW_LINK}>
                          {c.member.user.fullName}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span>{c.member.membershipNumber}</span>
                          <span className="tabular sm:hidden">
                            In {formatTime(c.checkedInAt)} · {formatMinutes(mins)}
                          </span>
                          {c.isOutOfHours && <StatusPill tone="warning">Out of hours</StatusPill>}
                          {longStay && <StatusPill tone="warning">Over 2 hours, missed check-out?</StatusPill>}
                        </div>
                      </div>
                      <div className="hidden sm:block">
                        <span className="whitespace-nowrap rounded-pill border border-border px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                          {METHOD_LABELS[c.method] ?? c.method}
                        </span>
                      </div>
                      <p className="hidden whitespace-nowrap text-sm text-muted-foreground sm:block">{formatTime(c.checkedInAt)}</p>
                      <p className={cn('tabular hidden whitespace-nowrap text-sm font-medium sm:block', longStay ? 'text-warning' : 'text-foreground')}>
                        {formatMinutes(mins)}
                      </p>
                      <div className="flex justify-end">
                        <CheckInRowActions gymId={user.gymId} checkinId={c.id} memberId={c.member.id} memberName={c.member.user.fullName} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </section>

      {/* History */}
      <section aria-labelledby="history-heading" className="space-y-4">
        <h2 id="history-heading" className="text-xs font-semibold text-muted-foreground">
          History
        </h2>
        <ListToolbar searchLabel="Search by member name or number" statuses={RANGE_FILTERS} filterParam="days" filterLabel="Date range" />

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
            <>
              <div className={cn('hidden gap-4 border-b border-border px-5 py-3 sm:grid', HISTORY_COLUMNS)}>
                <div />
                {['Member', 'Method', 'Date', 'Duration', 'Status'].map((h) => (
                  <p key={h} className="text-xs font-semibold text-muted-foreground">
                    {h}
                  </p>
                ))}
              </div>
              <ul className="divide-y divide-border">
                {history.data.map((c) => (
                  <li key={c.id} className={cn('relative grid items-center gap-4 px-5 py-3 transition-colors hover:bg-hover', HISTORY_COLUMNS)}>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                      <span className="text-xs font-semibold text-primary">{getInitials(c.member.user.fullName)}</span>
                    </div>
                    <div className="min-w-0">
                      <Link href={`/dashboard/members/${c.member.id}`} className={ROW_LINK}>
                        {c.member.user.fullName}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{c.member.membershipNumber}</span>
                        <span className="tabular sm:hidden">{formatDateTime(c.checkedInAt)}</span>
                        {c.isOutOfHours && <StatusPill tone="warning">Out of hours</StatusPill>}
                      </div>
                    </div>
                    <div className="hidden sm:block">
                      <span className="whitespace-nowrap rounded-pill border border-border px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                        {METHOD_LABELS[c.method] ?? c.method}
                      </span>
                    </div>
                    <p className="tabular hidden whitespace-nowrap text-sm text-muted-foreground sm:block">{formatDateTime(c.checkedInAt)}</p>
                    <p className="tabular hidden whitespace-nowrap text-sm text-muted-foreground sm:block">
                      {/* An auto check-out's time is when the job ran, so the length is unknown. */}
                      {c.isAutoCheckout ? (
                        <>
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">Unknown</span>
                        </>
                      ) : (
                        formatMinutes(minutesBetween(c.checkedInAt, c.checkedOutAt))
                      )}
                    </p>
                    <div>
                      {/* Auto usually means a missed check-out. */}
                      {!c.checkedOutAt ? (
                        <StatusPill tone="info">Checked in</StatusPill>
                      ) : c.isAutoCheckout ? (
                        <StatusPill tone="warning">Auto checkout</StatusPill>
                      ) : (
                        <StatusPill tone="neutral">Checked out</StatusPill>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </>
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
            noun={{ one: 'check-in', other: 'check-ins' }}
          />
        ) : null}
      </section>
    </PageContainer>
  );
}
