'use client';

import { useState } from 'react';
import { archiveOutline, createOutline } from 'ionicons/icons';
import { RowActionsMenu, StatusPill, type RowAction, type StatusTone } from '@gym-saas/ui';
import { cn, enumLabel } from '@/lib/utils';
import { archiveAnnouncement } from '@/lib/actions/announcements';
import { useToast } from '@/components/ui/toast-provider';
import { AnnouncementModal } from './announcement-modal';
import type { StaffAnnouncement } from '@/types/api';

type StatusFilter = 'ALL' | 'PUBLISHED' | 'SCHEDULED' | 'DRAFT' | 'ARCHIVED' | 'EXPIRED';

const TABS: { label: string; value: StatusFilter }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'Published', value: 'PUBLISHED' },
  { label: 'Scheduled', value: 'SCHEDULED' },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Archived', value: 'ARCHIVED' },
];

const STATUS_TONE: Record<StaffAnnouncement['status'], StatusTone> = {
  PUBLISHED: 'success',
  SCHEDULED: 'info',
  DRAFT: 'neutral',
  EXPIRED: 'neutral',
  ARCHIVED: 'neutral',
};

const ARCHIVABLE = new Set(['PUBLISHED', 'SCHEDULED', 'DRAFT']);
const ENDED = new Set(['ARCHIVED', 'EXPIRED']);

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)_6.5rem_2rem]';

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

interface Props {
  gymId: string;
  announcements: StaffAnnouncement[];
}

export function AnnouncementsClient({ gymId, announcements }: Props) {
  const [tab, setTab] = useState<StatusFilter>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [editAnnouncement, setEditAnnouncement] = useState<StaffAnnouncement | null>(null);
  const toast = useToast();

  const filtered = tab === 'ALL' ? announcements : announcements.filter((a) => a.status === tab);

  async function handleArchive(a: StaffAnnouncement) {
    try {
      const result = await archiveAnnouncement(gymId, a.id);
      if (result.error) toast.error(result.error);
      else toast.success('Announcement archived.');
    } catch {
      toast.error('Could not archive. Check your connection and try again.');
    }
  }

  function actionsFor(a: StaffAnnouncement): RowAction[] {
    const actions: RowAction[] = [];
    if (!ENDED.has(a.status)) {
      actions.push({ id: 'edit', label: 'Edit', icon: createOutline, onSelect: () => setEditAnnouncement(a) });
    }
    if (ARCHIVABLE.has(a.status)) {
      actions.push({
        id: 'archive',
        label: 'Archive',
        icon: archiveOutline,
        destructive: true,
        confirm: {
          title: `Archive "${a.title}"?`,
          message: 'This cannot be undone.',
          confirmLabel: 'Archive',
          variant: 'destructive',
        },
        onSelect: () => handleArchive(a),
      });
    }
    return actions;
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 bg-surface border border-border rounded-xl p-1">
          {TABS.map((t) => {
            const count = t.value === 'ALL'
              ? announcements.length
              : announcements.filter((a) => a.status === t.value).length;
            return (
              <button
                key={t.value}
                onClick={() => setTab(t.value)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-sm font-medium transition',
                  tab === t.value
                    ? 'bg-primary text-primary-foreground font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
                {count > 0 && (
                  <span className="ml-1.5 text-xs opacity-70">{count}</span>
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground text-sm py-2 font-semibold px-4 rounded-md hover:bg-primary-hover transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <span className="text-base leading-none">+</span>
          New announcement
        </button>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl p-12 text-center">
          <p className="text-sm text-muted-foreground">
            {tab === 'ALL' ? 'No announcements yet.' : `No ${tab.toLowerCase()} announcements.`}
          </p>
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-xl overflow-hidden">
          <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
            {['Announcement', 'Author', 'Schedule', 'Status', ''].map((h) => (
              <p key={h} className="text-xs font-semibold text-muted-foreground">
                {h}
              </p>
            ))}
          </div>
          <ul className="divide-y divide-border">
            {filtered.map((a) => (
              <li
                key={a.id}
                className={cn('grid grid-cols-1 gap-2 md:gap-4 items-center px-5 py-3 hover:bg-hover transition-colors', COLUMNS)}
              >
                <div className="min-w-0 order-first md:order-none">
                  <p className="text-sm font-medium text-foreground truncate">
                    {a.isPinned && <span className="mr-1.5" role="img" aria-label="Pinned">📌</span>}
                    {a.title}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{a.content}</p>
                </div>
                <p className="text-sm text-muted-foreground truncate">{a.createdByUser.fullName}</p>
                <div className="text-xs text-muted-foreground space-y-0.5">
                  {a.publishAt && (
                    <p>
                      {a.status === 'SCHEDULED' ? 'Publishes' : 'Published'} {formatDate(a.publishAt)}
                    </p>
                  )}
                  {a.expiresAt && <p>Expires {formatDate(a.expiresAt)}</p>}
                  {!a.publishAt && !a.expiresAt && <p>Created {formatDate(a.createdAt)}</p>}
                </div>
                {/* Under the title when the row stacks. */}
                <div className="-order-1 md:order-none">
                  <StatusPill tone={STATUS_TONE[a.status] ?? 'neutral'}>{enumLabel(a.status)}</StatusPill>
                </div>
                <div className="flex md:justify-end">
                  <RowActionsMenu label={`Actions for ${a.title}`} actions={actionsFor(a)} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Modals */}
      {createOpen && (
        <AnnouncementModal gymId={gymId} onClose={() => setCreateOpen(false)} />
      )}
      {editAnnouncement && (
        <AnnouncementModal
          gymId={gymId}
          announcement={editAnnouncement}
          onClose={() => setEditAnnouncement(null)}
        />
      )}
    </>
  );
}
