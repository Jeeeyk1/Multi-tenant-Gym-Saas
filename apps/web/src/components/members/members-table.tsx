'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { personOutline } from 'ionicons/icons';
import { RowActionsMenu, StatusPill } from '@gym-saas/ui';
import { cn, enumLabel } from '@/lib/utils';
import { MEMBER_STATUS_TONE } from '@/lib/member-status';
import type { MemberListItem } from '@/types/api';

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_7rem_6.5rem_2rem]';

/** Expiry is a calendar date (YYYY-MM-DD); format it without shifting into the viewer's timezone. */
function formatDate(isoDate: string): string {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

interface Props {
  /** One page of members, already searched and filtered by the API. */
  members: MemberListItem[];
}

export function MembersTable({ members }: Props) {
  const router = useRouter();

  return (
    <>
      {/* Table header */}
      <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
        {['Member', 'Email', 'Plan', 'Expiry', 'Status', ''].map((h) => (
          <p key={h} className="text-xs font-semibold text-muted-foreground">
            {h}
          </p>
        ))}
      </div>

      <ul className="divide-y divide-border">
        {members.map((m) => (
          <li key={m.id} className={cn('grid grid-cols-1 gap-2 md:gap-4 items-center px-5 py-3 hover:bg-hover transition-colors', COLUMNS)}>
            <div className="order-first md:order-none">
              <Link href={`/dashboard/members/${m.id}`} className="text-sm font-medium text-foreground hover:text-primary transition">
                {m.user.fullName}
              </Link>
              <p className="text-xs text-muted-foreground font-mono">{m.membershipNumber}</p>
            </div>
            <p className="text-sm text-muted-foreground truncate" title={m.user.email}>
              {m.user.email}
            </p>
            <p className="text-sm text-muted-foreground truncate">{m.membershipPlan?.name ?? '—'}</p>
            <p className="tabular text-sm text-muted-foreground whitespace-nowrap">{formatDate(m.expiryDate)}</p>
            {/* Under the name when the row stacks. */}
            <div className="-order-1 md:order-none">
              <StatusPill tone={MEMBER_STATUS_TONE[m.status] ?? 'neutral'}>{enumLabel(m.status)}</StatusPill>
            </div>
            <div className="flex md:justify-end">
              <RowActionsMenu
                label={`Actions for ${m.user.fullName}`}
                actions={[
                  { id: 'view', label: 'View member', icon: personOutline, onSelect: () => router.push(`/dashboard/members/${m.id}`) },
                ]}
              />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
