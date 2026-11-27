import Link from 'next/link';
import { MemberStatus } from '@gym-saas/contracts';
import { StatusPill, type StatusTone } from '@gym-saas/ui';
import type { MemberListItem } from '@/types/api';

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  [MemberStatus.ACTIVE]: { label: 'Active', tone: 'success' },
  [MemberStatus.EXPIRED]: { label: 'Expired', tone: 'danger' },
  [MemberStatus.SUSPENDED]: { label: 'Suspended', tone: 'warning' },
};

/** Expiry is a calendar date (YYYY-MM-DD); format it without shifting to the viewer's timezone. */
function formatDate(isoDate: string): string {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** One page of members, already searched and filtered by the API. */
export function MembersTable({ members }: { members: MemberListItem[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-border bg-background text-left text-eyebrow uppercase text-muted">
            <th className="px-5 py-3 font-semibold">Member</th>
            <th className="px-5 py-3 font-semibold">Email</th>
            <th className="px-5 py-3 font-semibold">Plan</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 font-semibold">Expires</th>
            <th className="px-5 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id} className="border-b border-border transition-colors last:border-0 hover:bg-hover">
              <td className="px-5 py-3">
                <p className="font-medium text-foreground">{m.user.fullName}</p>
                <p className="font-mono text-xs text-muted">{m.membershipNumber}</p>
              </td>
              <td className="max-w-[16rem] truncate px-5 py-3 text-muted" title={m.user.email}>
                {m.user.email}
              </td>
              <td className="px-5 py-3 text-muted">{m.membershipPlan?.name ?? '—'}</td>
              <td className="px-5 py-3">
                <StatusPill tone={STATUS[m.status]?.tone ?? 'neutral'}>{STATUS[m.status]?.label ?? m.status}</StatusPill>
              </td>
              <td className="tabular whitespace-nowrap px-5 py-3 text-muted">{formatDate(m.expiryDate)}</td>
              <td className="px-5 py-3 text-right">
                <Link href={`/dashboard/members/${m.id}`} className="text-sm font-semibold text-primary hover:underline">
                  Open
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
