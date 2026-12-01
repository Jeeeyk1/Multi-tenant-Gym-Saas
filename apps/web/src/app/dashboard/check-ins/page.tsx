import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { StatusPill } from '@gym-saas/ui';
import { cn } from '@/lib/utils';
import { CheckInRowActions } from '@/components/dashboard/check-in-row-actions';
import type { StaffCheckIn, CheckInsPage } from '@/types/api';

export const metadata: Metadata = { title: 'Check-ins' };

const METHOD_LABELS: Record<string, string> = {
  MANUAL_STAFF: 'Staff',
  QR_STAFF_SCAN: 'QR scan',
  QR_SELF_SCAN: 'QR self-scan',
  APP_SELF_CHECKIN: 'App',
};

// Header and rows share one template so the columns line up.
const ACTIVE_COLUMNS =
  'grid-cols-[2.25rem_minmax(0,1fr)_2rem] sm:grid-cols-[2.25rem_minmax(0,1fr)_6.5rem_5.5rem_4.5rem_2rem]';
const HISTORY_COLUMNS =
  'grid-cols-[2.25rem_minmax(0,1fr)_auto] sm:grid-cols-[2.25rem_minmax(0,1fr)_6.5rem_8.5rem_4.5rem_8.5rem]';

function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function elapsedMinutes(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
}

function formatDuration(inIso: string, outIso: string | null | undefined): string {
  const end = outIso ? new Date(outIso).getTime() : Date.now();
  const mins = Math.floor((end - new Date(inIso).getTime()) / 60_000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function CheckInsPage({ searchParams }: Props) {
  const [user, { page: pageParam }] = await Promise.all([getSessionUser(), searchParams]);
  if (!user) return null;
  if (!user.permissions.includes('checkins.manage')) redirect('/dashboard');

  const page = Math.max(1, parseInt(pageParam ?? '1', 10) || 1);

  const [active, history] = await Promise.all([
    api.get<StaffCheckIn[]>(`/gyms/${user.gymId}/checkins/active`).catch(() => [] as StaffCheckIn[]),
    api.get<CheckInsPage>(`/gyms/${user.gymId}/checkins?page=${page}&limit=25`).catch(() => null),
  ]);

  const historyItems = history?.data ?? [];
  const meta = history?.meta ?? { total: 0, page: 1, limit: 25, totalPages: 1 };

  return (
    <div className="p-8 space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Check-ins</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {active.length} active now · {meta.total} total recorded
          </p>
        </div>
      </div>

      {/* Active now */}
      <section>
        <h2 className="text-xs font-semibold text-muted-foreground mb-3">
          Currently active ({active.length})
        </h2>
        {active.length === 0 ? (
          <div className="bg-surface border border-border rounded-xl p-8 text-center">
            <p className="text-sm text-muted-foreground">No one is checked in right now.</p>
          </div>
        ) : (
          <div className="bg-surface border border-border rounded-xl overflow-hidden">
            <div className={cn('hidden sm:grid gap-4 px-5 py-3 border-b border-border', ACTIVE_COLUMNS)}>
              <div />
              {['Member', 'Method', 'Checked in', 'Duration', ''].map((h) => (
                <p key={h} className="text-xs font-semibold text-muted-foreground">{h}</p>
              ))}
            </div>
            <ul className="divide-y divide-border">
              {active.map((c) => {
                const elapsed = elapsedMinutes(c.checkedInAt);
                return (
                  <li key={c.id} className={cn('grid items-center gap-4 px-5 py-3 hover:bg-hover transition-colors', ACTIVE_COLUMNS)}>
                    <div className="w-9 h-9 rounded-full bg-background border border-border flex items-center justify-center shrink-0">
                      <span className="text-xs font-semibold text-primary">{getInitials(c.member.user.fullName)}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <Link href={`/dashboard/members/${c.member.id}`} className="text-sm font-medium text-foreground hover:text-primary transition truncate block">
                        {c.member.user.fullName}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{c.member.membershipNumber}</span>
                        {c.isOutOfHours && <StatusPill tone="warning">Out of hours</StatusPill>}
                      </div>
                    </div>
                    <div className="hidden sm:block">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-pill border border-border text-muted-foreground whitespace-nowrap">
                        {METHOD_LABELS[c.method] ?? c.method}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground hidden sm:block whitespace-nowrap">{formatTime(c.checkedInAt)}</p>
                    <p className={cn('text-sm font-medium hidden sm:block whitespace-nowrap', elapsed > 120 ? 'text-warning' : 'text-foreground')}>
                      {formatDuration(c.checkedInAt, null)}
                    </p>
                    <div className="flex justify-end">
                      <CheckInRowActions
                        gymId={user.gymId}
                        checkinId={c.id}
                        memberId={c.member.id}
                        memberName={c.member.user.fullName}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* History */}
      <section>
        <h2 className="text-xs font-semibold text-muted-foreground mb-3">
          History
        </h2>
        <div className="bg-surface border border-border rounded-xl overflow-hidden">
          <div className={cn('hidden sm:grid gap-4 px-5 py-3 border-b border-border', HISTORY_COLUMNS)}>
            <div />
            {['Member', 'Method', 'Date', 'Duration', 'Status'].map((h) => (
              <p key={h} className="text-xs font-semibold text-muted-foreground">{h}</p>
            ))}
          </div>

          {historyItems.length === 0 ? (
            <p className="text-sm text-muted-foreground py-10 text-center">No check-in history yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {historyItems.map((c) => (
                <li key={c.id} className={cn('grid items-center gap-4 px-5 py-3 hover:bg-hover transition-colors', HISTORY_COLUMNS)}>
                  <div className="w-9 h-9 rounded-full bg-background border border-border flex items-center justify-center shrink-0">
                    <span className="text-xs font-semibold text-primary">{getInitials(c.member.user.fullName)}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <Link href={`/dashboard/members/${c.member.id}`} className="text-sm font-medium text-foreground hover:text-primary transition truncate block">
                      {c.member.user.fullName}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{c.member.membershipNumber}</span>
                      {c.isOutOfHours && <StatusPill tone="warning">Out of hours</StatusPill>}
                    </div>
                  </div>
                  <div className="hidden sm:block">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-pill border border-border text-muted-foreground whitespace-nowrap">
                      {METHOD_LABELS[c.method] ?? c.method}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground hidden sm:block whitespace-nowrap">
                    {formatDateTime(c.checkedInAt)}
                  </p>
                  <p className="text-sm text-muted-foreground hidden sm:block whitespace-nowrap">
                    {/* An auto check-out's time is when the job ran, so the length is unknown. */}
                    {c.isAutoCheckout ? <><span aria-hidden="true">—</span><span className="sr-only">Unknown</span></> : formatDuration(c.checkedInAt, c.checkedOutAt)}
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
          )}
        </div>

        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-muted-foreground">
              Page {meta.page} of {meta.totalPages} · {meta.total} total
            </p>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={`/dashboard/check-ins?page=${page - 1}`} className="bg-surface text-sm px-3 py-1.5 rounded-md border border-border text-foreground hover:text-foreground hover:border-foreground/30 transition font-semibold hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                  ← Prev
                </Link>
              )}
              {page < meta.totalPages && (
                <Link href={`/dashboard/check-ins?page=${page + 1}`} className="bg-surface text-sm px-3 py-1.5 rounded-md border border-border text-foreground hover:text-foreground hover:border-foreground/30 transition font-semibold hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                  Next →
                </Link>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
