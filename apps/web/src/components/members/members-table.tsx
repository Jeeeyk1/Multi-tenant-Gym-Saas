import Link from 'next/link';
import { MemberStatus } from '@gym-saas/contracts';
import { StatusPill } from '@gym-saas/ui';
import { cn, enumLabel } from '@/lib/utils';
import { MEMBER_STATUS_TONE } from '@/lib/member-status';
import { formatCalendarDate, isPastExpiry } from './calendar-date';
import type { MemberListItem } from '@/types/api';

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_7rem_6.5rem]';

interface Props {
  /** One page of members, already searched and filtered by the API. */
  members: MemberListItem[];
  /** Today (YYYY-MM-DD) in the gym's timezone, or null when it couldn't be loaded (then only the status counts). */
  gymToday: string | null;
}

/**
 * From `md` up, a row per member under column headers. Narrower, each row is a two-line card: name and status,
 * then plan and expiry. The name's link covers the whole row.
 */
export function MembersTable({ members, gymToday }: Props) {
  return (
    <>
      <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
        {['Member', 'Email', 'Plan', 'Expiry', 'Status'].map((h) => (
          <p key={h} className="text-xs font-semibold text-muted-foreground">
            {h}
          </p>
        ))}
      </div>

      <ul className="divide-y divide-border">
        {members.map((m) => {
          const expiry = formatCalendarDate(m.expiryDate);
          // By date as well as status: a suspended member's past expiry still reads "Expired". Dates are compared
          // in the gym's calendar, so a membership on its last day still reads "Expires".
          const expired =
            m.status === MemberStatus.EXPIRED || (!!m.expiryDate && !!gymToday && isPastExpiry(m.expiryDate, gymToday));
          return (
            <li
              key={m.id}
              className={cn(
                'relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-5 py-3 hover:bg-hover transition-colors md:gap-4',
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
              <p className="hidden text-sm text-muted-foreground truncate md:block" title={m.user.email}>
                {m.user.email}
              </p>
              <p className="hidden text-sm text-muted-foreground truncate md:block">{m.membershipPlan?.name ?? '—'}</p>
              <p className="hidden tabular text-sm text-muted-foreground whitespace-nowrap md:block">{expiry}</p>
              <div>
                <StatusPill tone={MEMBER_STATUS_TONE[m.status] ?? 'neutral'}>{enumLabel(m.status)}</StatusPill>
              </div>
              <p className="col-span-2 truncate text-sm text-muted-foreground md:hidden">
                {m.membershipPlan?.name ?? 'No plan'} · {expired ? 'Expired' : 'Expires'} {expiry}
              </p>
            </li>
          );
        })}
      </ul>
    </>
  );
}
