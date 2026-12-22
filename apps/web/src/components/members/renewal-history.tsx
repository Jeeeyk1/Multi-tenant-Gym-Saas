import { cloudOfflineOutline, receiptOutline } from 'ionicons/icons';
import { EmptyState } from '@gym-saas/ui';
import { formatPeso } from '@/lib/utils';
import type { RenewalRecord } from '@/types/api';
import { formatCalendarDate } from './calendar-date';
import { HubSection } from './hub-section';

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** The member's renewals, newest first. `null` when they couldn't be loaded. */
export function RenewalHistory({ renewals }: { renewals: RenewalRecord[] | null }) {
  return (
    <HubSection id="renewals" title="Renewal history">
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {renewals === null ? (
          <EmptyState icon={cloudOfflineOutline} tone="error" title="Couldn't load renewals" message="Reload the page to try again." />
        ) : renewals.length === 0 ? (
          <EmptyState icon={receiptOutline} title="No renewals yet" message="Each renewal shows here with its amount and new expiry." />
        ) : (
          <ul className="divide-y divide-border">
            {renewals.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {formatPeso(r.amountPaid)}
                    {r.paymentMethod && <span className="font-normal text-muted-foreground"> · {r.paymentMethod}</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatCalendarDate(r.previousExpiry)} → {formatCalendarDate(r.newExpiry)}
                  </p>
                  {r.notes && <p className="mt-0.5 break-words text-xs italic text-muted-foreground">{r.notes}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs text-muted-foreground">{formatDay(r.renewedAt)}</p>
                  <p className="text-xs text-muted-foreground">{r.renewedByUser.fullName}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </HubSection>
  );
}
