import { cloudOfflineOutline, enterOutline } from 'ionicons/icons';
import { EmptyState, StatusPill } from '@gym-saas/ui';
import type { CheckInsPage } from '@/types/api';
import { HubSection } from './hub-section';

const METHOD_LABELS: Record<string, string> = {
  MANUAL_STAFF: 'Staff',
  QR_STAFF_SCAN: 'QR scan',
  QR_SELF_SCAN: 'QR self-scan',
  APP_SELF_CHECKIN: 'App',
};

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** The member's latest check-ins. `null` when they couldn't be loaded. */
export function RecentVisits({ visits }: { visits: CheckInsPage | null }) {
  const aside =
    visits && visits.meta.total > visits.data.length ? (
      <span className="text-sm text-muted">
        Last {visits.data.length} of {visits.meta.total.toLocaleString('en-US')}
      </span>
    ) : null;

  return (
    <HubSection id="visits" title="Recent visits" aside={aside}>
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {visits === null ? (
          <EmptyState icon={cloudOfflineOutline} tone="error" title="Couldn't load visits" message="Reload the page to try again." />
        ) : visits.data.length === 0 ? (
          <EmptyState icon={enterOutline} title="No visits yet" message="Check-ins from the app, the QR scanner and the front desk appear here." />
        ) : (
          <ul className="divide-y divide-border">
            {visits.data.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{formatDay(c.checkedInAt)}</p>
                  <p className="tabular text-xs text-muted-foreground">
                    {formatTime(c.checkedInAt)}
                    {/* An auto check-out's time is when the job ran, not when they left. */}
                    {c.checkedOutAt && !c.isAutoCheckout ? ` – ${formatTime(c.checkedOutAt)}` : null}
                    {' · '}
                    {METHOD_LABELS[c.method] ?? c.method}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {c.isOutOfHours && <StatusPill tone="warning">Out of hours</StatusPill>}
                  {!c.checkedOutAt ? (
                    <StatusPill tone="info">In the gym</StatusPill>
                  ) : c.isAutoCheckout ? (
                    <StatusPill tone="neutral">Auto check-out</StatusPill>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </HubSection>
  );
}
