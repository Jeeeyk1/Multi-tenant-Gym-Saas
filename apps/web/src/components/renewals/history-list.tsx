import Link from 'next/link';
import { cn, formatPeso } from '@/lib/utils';
import { formatCalendarDate } from '@/components/members/calendar-date';
import type { GymRenewal } from '@/types/api';

// Header and rows share one template so the columns line up.
const COLUMNS = 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_7rem_7rem_7.5rem_7rem_minmax(0,1fr)]';

const METHOD_LABEL: Record<string, string> = {
  CASH: 'Cash',
  GCASH: 'GCash',
  BANK_TRANSFER: 'Bank transfer',
  CREDIT_CARD: 'Card',
};

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * From `lg` up, a row per renewal under column headers. Narrower, each row is a card: name and amount, then plan and
 * method, then when, by whom, and the new expiry. The name's link covers the row.
 */
export function HistoryList({ renewals }: { renewals: GymRenewal[] }) {
  return (
    <>
      <div className={cn('hidden lg:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
        {['Member', 'Plan', 'Amount', 'Method', 'New expiry', 'Date', 'Renewed by'].map((h) => (
          <p key={h} className="text-xs font-semibold text-muted-foreground">
            {h}
          </p>
        ))}
      </div>

      <ul className="divide-y divide-border">
        {renewals.map((r) => {
          const plan = r.member.membershipPlan?.name ?? 'No plan';
          const method = r.paymentMethod ? (METHOD_LABEL[r.paymentMethod] ?? r.paymentMethod) : null;
          return (
            <li
              key={r.id}
              className={cn(
                'relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-5 py-3 hover:bg-hover transition-colors lg:gap-4',
                COLUMNS,
              )}
            >
              <div className="min-w-0">
                <Link
                  href={`/dashboard/members/${r.member.id}`}
                  className="block truncate text-sm font-medium text-foreground after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-focus-ring"
                >
                  {r.member.user.fullName}
                </Link>
                <p className="hidden text-xs text-muted-foreground font-mono lg:block">{r.member.membershipNumber}</p>
              </div>
              <p className="hidden truncate text-sm text-foreground lg:block">{plan}</p>
              <p className="tabular text-right text-sm font-semibold text-foreground lg:text-left">{formatPeso(r.amountPaid)}</p>
              <p className="hidden truncate text-sm text-muted-foreground lg:block">{method ?? '—'}</p>
              <p className="hidden tabular whitespace-nowrap text-sm text-foreground lg:block">{formatCalendarDate(r.newExpiry)}</p>
              <p className="hidden tabular whitespace-nowrap text-sm text-muted-foreground lg:block">{formatDay(r.renewedAt)}</p>
              <p className="hidden truncate text-sm text-muted-foreground lg:block">{r.renewedByUser.fullName}</p>

              <p className="col-span-2 truncate text-sm text-muted-foreground lg:hidden">
                {plan}
                {method && ` · ${method}`} · new expiry {formatCalendarDate(r.newExpiry)}
              </p>
              <p className="col-span-2 truncate text-xs text-muted-foreground lg:hidden">
                {formatDay(r.renewedAt)} by {r.renewedByUser.fullName}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
