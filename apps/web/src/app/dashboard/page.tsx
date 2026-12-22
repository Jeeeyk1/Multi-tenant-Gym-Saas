import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { cloudOfflineOutline, enterOutline } from 'ionicons/icons';
import { RenewalDueRange } from '@gym-saas/contracts';
import { EmptyState, PageContainer, PageHeader, StatCard, StatusPill } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { deniedPageLabel } from '@/lib/access';
import { api } from '@/lib/api';
import { AccessDeniedToast } from '@/components/dashboard/access-denied-toast';
import { CheckInRowActions } from '@/components/dashboard/check-in-row-actions';
import { CheckinsTrendChart } from '@/components/dashboard/checkins-trend-chart';
import { RetryButton } from '@/components/dashboard/retry-button';
import { cn, formatCalendarDate, formatDuration, formatTime } from '@/lib/utils';
import type { StaffCheckIn, MembersPage, CheckinsTrendPoint, ExpiringMemberships } from '@/types/api';

export const metadata: Metadata = { title: 'Dashboard' };

/** Look-ahead for the "expiring soon" card and the renewals-due list. */
const EXPIRING_DAYS = 7;

/** Whole days from the gym's today (YYYY-MM-DD) to an expiry date. */
function daysUntil(expiryDate: string, today: string): number {
  return Math.round((Date.parse(`${expiryDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** A check-in this long is probably a missed check-out, so it is flagged for staff. */
const LONG_STAY_MINUTES = 120;

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function elapsedMinutes(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
}

/** A stat card that opens the page behind its number. Without `href` (no permission for that page) it's a plain card. */
function StatLink({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return <>{children}</>;
  return (
    <Link href={href} className="group block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
      {children}
    </Link>
  );
}

const LINKED_CARD = 'h-full transition-colors group-hover:bg-hover';
const SECTION_HEADING = 'text-body font-semibold text-foreground';

/** "+12 vs yesterday", "4 fewer than yesterday", "Same as yesterday". */
function versusYesterday(today: number, yesterday: number) {
  const diff = today - yesterday;
  if (diff === 0) return <span>Same as yesterday</span>;
  return (
    <span>
      <span className={cn('font-semibold', diff > 0 ? 'text-success' : 'text-foreground')}>
        {diff > 0 ? `+${diff}` : diff}
      </span>{' '}
      vs yesterday
    </span>
  );
}

interface Props {
  /** Set when another page sent the user here because they can't open it. */
  searchParams: Promise<{ denied?: string | string[] }>;
}

export default async function DashboardPage({ searchParams }: Props) {
  const [user, { denied }] = await Promise.all([getSessionUser(), searchParams]);
  if (!user) return null;
  const deniedPage = deniedPageLabel(denied);

  const firstName = user.fullName?.trim().split(/\s+/)[0] || user.email;
  const canViewReports = user.permissions.includes('reports.view');
  const canRenew = user.permissions.includes('members.renew');
  const canCheckIn = user.permissions.includes('checkins.manage');
  const canViewMembers = user.permissions.includes('members.view');

  // allSettled: one failing call shows an error in its own section instead of a misleading 0.
  const [activeRes, membersRes, trendRes, expiringRes] = await Promise.allSettled([
    api.get<StaffCheckIn[]>(`/gyms/${user.gymId}/checkins/active`),
    api.get<MembersPage>(`/gyms/${user.gymId}/members?page=1&limit=1`),
    canViewReports
      ? api.get<CheckinsTrendPoint[]>(`/gyms/${user.gymId}/reports/checkins-trend?days=7`)
      : Promise.resolve([] as CheckinsTrendPoint[]),
    canRenew
      ? api.get<ExpiringMemberships>(`/gyms/${user.gymId}/members/expiring?days=${EXPIRING_DAYS}`)
      : Promise.resolve(null),
  ]);

  const activeCheckIns = activeRes.status === 'fulfilled' ? activeRes.value : null;
  const totalMembers = membersRes.status === 'fulfilled' ? membersRes.value.meta.total : null;
  const trend = trendRes.status === 'fulfilled' ? trendRes.value : null;
  const expiring = expiringRes.status === 'fulfilled' ? expiringRes.value : null;
  const kpiCount = 2 + (canViewReports ? 1 : 0) + (canRenew ? 1 : 0);

  // The trend runs oldest → today, one point per day.
  const today = trend && trend.length ? trend[trend.length - 1].count : null;
  const yesterday = trend && trend.length > 1 ? trend[trend.length - 2].count : null;

  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <PageContainer className="space-y-8">
      {deniedPage ? <AccessDeniedToast page={deniedPage} /> : null}
      <PageHeader
        title="Dashboard"
        eyebrow={
          <>
            {getGreeting()}
            {firstName ? (
              <>
                , <span className="font-semibold text-foreground">{firstName}</span>
              </>
            ) : null}{' '}
            · {dateLabel}
          </>
        }
      />

      {/* KPIs */}
      <div className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2', kpiCount === 3 && 'xl:grid-cols-3', kpiCount === 4 && 'xl:grid-cols-4')}>
        <StatLink href={canCheckIn ? '/dashboard/check-ins' : undefined}>
          <StatCard
            live
            label="In the gym now"
            value={activeCheckIns ? activeCheckIns.length : '—'}
            sub={activeCheckIns ? (activeCheckIns.length === 1 ? 'Member checked in' : 'Members checked in') : "Couldn't load"}
            className={LINKED_CARD}
          />
        </StatLink>
        {canViewReports && (
          <StatLink href={canCheckIn ? '/dashboard/check-ins?days=1' : undefined}>
            <StatCard
              label="Check-ins today"
              value={today ?? '—'}
              sub={today !== null && yesterday !== null ? versusYesterday(today, yesterday) : "Couldn't load"}
              className={LINKED_CARD}
            />
          </StatLink>
        )}
        {canRenew && (
          <StatLink href={`/dashboard/renewals?range=${RenewalDueRange.NEXT_7_DAYS}`}>
            <StatCard
              label={`Expiring in ${EXPIRING_DAYS} days`}
              value={expiring ? expiring.expiringSoon : '—'}
              sub={
                expiring ? (
                  expiring.expired > 0 ? (
                    <span>
                      <span className="font-semibold text-destructive-text">{expiring.expired} already expired</span>
                    </span>
                  ) : (
                    'Active memberships ending soon'
                  )
                ) : (
                  "Couldn't load"
                )
              }
              className={LINKED_CARD}
            />
          </StatLink>
        )}
        <StatLink href={canViewMembers ? '/dashboard/members' : undefined}>
          <StatCard
            label="Members"
            value={totalMembers ?? '—'}
            sub={totalMembers !== null ? 'Across all plans' : "Couldn't load"}
            className={LINKED_CARD}
          />
        </StatLink>
      </div>

      {/* Renewals due: the soonest expiries, each linking to the member */}
      {canRenew && expiring && expiring.soonest.length > 0 && (
        <section aria-labelledby="renewals-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="renewals-heading" className={SECTION_HEADING}>
              Renewals due
            </h2>
            <span className="text-sm text-muted">
              {expiring.expiringSoon} in the next {EXPIRING_DAYS} days
            </span>
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {expiring.soonest.map((m) => {
              const days = daysUntil(m.expiryDate, expiring.from);
              return (
                <li key={m.id}>
                  <Link
                    href={`/dashboard/members/${m.id}`}
                    className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{m.fullName}</p>
                      <p className="font-mono text-xs text-muted-foreground">{m.membershipNumber}</p>
                    </div>
                    <StatusPill tone={days <= 1 ? 'danger' : 'warning'}>
                      {days === 0 ? 'Ends today' : days === 1 ? 'Ends tomorrow' : `Ends in ${days} days`}
                    </StatusPill>
                    <span className="hidden text-xs text-muted sm:inline">{formatCalendarDate(m.expiryDate)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Check-ins trend */}
      {canViewReports && trend && <CheckinsTrendChart gymId={user.gymId} initialData={trend} />}

      {/* Who's in right now */}
      <section aria-labelledby="active-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="active-heading" className={SECTION_HEADING}>
            In the gym now
          </h2>
          {activeCheckIns && activeCheckIns.length > 0 ? (
            <span className="text-sm text-muted">{activeCheckIns.length} checked in</span>
          ) : null}
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          {activeCheckIns === null ? (
            <EmptyState
              icon={cloudOfflineOutline}
              tone="error"
              title="Couldn't load who's in the gym"
              message="Check your connection and try again."
              action={<RetryButton />}
            />
          ) : activeCheckIns.length === 0 ? (
            <EmptyState
              icon={enterOutline}
              title="No one is checked in right now"
              message="Check-ins from the app, the QR scanner and the front desk appear here as they happen."
            />
          ) : (
            <ul className="divide-y divide-border">
              {activeCheckIns.map((checkin) => {
                const elapsed = elapsedMinutes(checkin.checkedInAt);
                const longStay = elapsed > LONG_STAY_MINUTES;
                return (
                  <li key={checkin.id} className="flex items-center gap-4 px-5 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10">
                      <span className="text-xs font-bold text-primary">{getInitials(checkin.member.user.fullName)}</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/dashboard/members/${checkin.member.id}`}
                        className="block truncate text-sm font-medium text-foreground transition hover:text-primary"
                      >
                        {checkin.member.user.fullName}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono">{checkin.member.membershipNumber}</span>
                        {checkin.isOutOfHours && <StatusPill tone="warning">Out of hours</StatusPill>}
                        {longStay && <StatusPill tone="warning">Over 2 hours, missed check-out?</StatusPill>}
                      </div>
                    </div>

                    <div className="hidden shrink-0 text-right sm:block">
                      <p className={cn('tabular text-sm font-semibold', longStay ? 'text-warning' : 'text-foreground')}>
                        {formatDuration(elapsed)}
                      </p>
                      <p className="text-xs text-muted">since {formatTime(checkin.checkedInAt)}</p>
                    </div>

                    <div className="shrink-0">
                      <CheckInRowActions
                        gymId={user.gymId}
                        checkinId={checkin.id}
                        memberId={checkin.member.id}
                        memberName={checkin.member.user.fullName}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </PageContainer>
  );
}
