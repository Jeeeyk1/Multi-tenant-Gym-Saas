'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { personOutline } from 'ionicons/icons';
import { RowActionsMenu, StatusPill, type StatusTone } from '@gym-saas/ui';
import { cn, enumLabel } from '@/lib/utils';
import type { MemberListItem } from '@/types/api';

const STATUS_TONE: Record<MemberListItem['status'], StatusTone> = {
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  EXPIRED: 'danger',
  DELETED: 'neutral',
};

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_7rem_6.5rem_2rem]';

interface Props {
  members: MemberListItem[];
}

export function MembersTable({ members }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.user.fullName.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        m.membershipNumber.toLowerCase().includes(q),
    );
  }, [members, search]);

  return (
    <div className="space-y-4">
      <input
        type="text"
        placeholder="Search name, email, or membership #…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full max-w-sm bg-surface py-2 text-sm border border-border rounded-md px-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
      />

      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        {/* Table header */}
        <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
          {['Member', 'Email', 'Plan', 'Expiry', 'Status', ''].map((h) => (
            <p key={h} className="text-xs font-semibold text-muted-foreground">
              {h}
            </p>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            {search.trim() ? 'No members match your search.' : 'No members found.'}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((m) => (
              <li key={m.id} className={cn('grid grid-cols-1 gap-2 md:gap-4 items-center px-5 py-3 hover:bg-hover transition-colors', COLUMNS)}>
                <div className="order-first md:order-none">
                  <Link href={`/dashboard/members/${m.id}`} className="text-sm font-medium text-foreground hover:text-primary transition">
                    {m.user.fullName}
                  </Link>
                  <p className="text-xs text-muted-foreground font-mono">{m.membershipNumber}</p>
                </div>
                <p className="text-sm text-muted-foreground truncate">{m.user.email}</p>
                <p className="text-sm text-muted-foreground truncate">{m.membershipPlan?.name ?? '—'}</p>
                <p className="text-sm text-muted-foreground whitespace-nowrap">
                  {new Date(m.expiryDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
                {/* Under the name when the row stacks. */}
                <div className="-order-1 md:order-none">
                  <StatusPill tone={STATUS_TONE[m.status] ?? 'neutral'}>{enumLabel(m.status)}</StatusPill>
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
        )}
      </div>
    </div>
  );
}
