'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { refreshOutline } from 'ionicons/icons';
import { Button, StatusPill } from '@gym-saas/ui';
import { cn } from '@/lib/utils';
import { formatCalendarDate } from '@/components/members/calendar-date';
import type { MembershipPlan, RenewalDueMember } from '@/types/api';
import { RenewDialog } from './renew-dialog';
import { expiryLabel } from './expiry-label';

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_10rem_7rem_6.5rem]';

function formatVisit(iso: string | null): string {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface Props {
  gymId: string;
  members: RenewalDueMember[];
  /** The gym's local date the list was counted from, YYYY-MM-DD. */
  today: string;
  plans: MembershipPlan[];
  canRenew: boolean;
}

/**
 * From `md` up, a row per member under column headers. Narrower, each row is a card: name and Renew, then how soon
 * it ends and the plan, then the last visit. The name's link covers the row; Renew sits above it.
 */
export function DueList({ gymId, members, today, plans, canRenew }: Props) {
  const [renewing, setRenewing] = useState<RenewalDueMember | null>(null);
  const closeRenew = useCallback(() => setRenewing(null), []);

  return (
    <>
      <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
        {['Member', 'Plan', 'Expiry', 'Last visit'].map((h) => (
          <p key={h} className="text-xs font-semibold text-muted-foreground">
            {h}
          </p>
        ))}
        <span className="sr-only">Actions</span>
      </div>

      <ul className="divide-y divide-border">
        {members.map((m) => {
          const expiry = expiryLabel(m.expiryDate, today);
          return (
            <li
              key={m.id}
              className={cn(
                'relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-hover transition-colors md:gap-4',
                COLUMNS,
              )}
            >
              <div className="min-w-0">
                <Link
                  href={`/dashboard/members/${m.id}`}
                  className="block truncate text-sm font-medium text-foreground after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-focus-ring"
                >
                  {m.user.fullName}
                </Link>
                <p className="hidden text-xs text-muted-foreground font-mono md:block">{m.membershipNumber}</p>
              </div>
              <p className="hidden truncate text-sm text-muted-foreground md:block">{m.membershipPlan?.name ?? 'No plan'}</p>
              <div className="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:col-span-1 md:row-start-auto md:block">
                <StatusPill tone={expiry.tone}>{expiry.text}</StatusPill>
                <span className="tabular text-xs text-muted-foreground md:mt-0.5 md:block">
                  {formatCalendarDate(m.expiryDate)}
                  <span className="md:hidden"> · {m.membershipPlan?.name ?? 'No plan'}</span>
                </span>
              </div>
              <p className="col-span-2 row-start-3 text-xs text-muted-foreground md:col-span-1 md:row-start-auto md:text-sm">
                <span className="md:hidden">Last visit </span>
                {formatVisit(m.lastCheckInAt)}
              </p>
              <div className="relative z-[1] col-start-2 row-start-1 justify-self-end md:col-start-auto md:row-start-auto">
                {canRenew && (
                  <Button
                    variant="secondary"
                    icon={refreshOutline}
                    onClick={() => setRenewing(m)}
                    aria-label={`Renew ${m.user.fullName}`}
                  >
                    Renew
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {renewing && (
        <RenewDialog
          gymId={gymId}
          member={{ id: renewing.id, fullName: renewing.user.fullName, membershipPlan: renewing.membershipPlan }}
          plans={plans}
          onClose={closeRenew}
        />
      )}
    </>
  );
}
