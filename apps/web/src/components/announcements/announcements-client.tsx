'use client';

import { useState } from 'react';
import { addOutline, archiveOutline, createOutline, pinOutline } from 'ionicons/icons';
import { Button, Icon, PageHeader, RowActionsMenu, SegmentedControl, StatusPill, type RowAction, type StatusTone } from '@gym-saas/ui';
import { cn, enumLabel, formatDateTime, formatShortDate } from '@/lib/utils';
import { archiveAnnouncement } from '@/lib/actions/announcements';
import { useToast } from '@/components/ui/toast-provider';
import { AnnouncementModal } from './announcement-modal';
import type { StaffAnnouncement } from '@/types/api';

type AnnouncementStatus = StaffAnnouncement['status'];
type StatusFilter = 'ALL' | AnnouncementStatus;

const TABS: { label: string; value: StatusFilter }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'Published', value: 'PUBLISHED' },
  { label: 'Scheduled', value: 'SCHEDULED' },
  { label: 'Draft', value: 'DRAFT' },
  { label: 'Expired', value: 'EXPIRED' },
  { label: 'Archived', value: 'ARCHIVED' },
];

const STATUS_TONE: Record<StaffAnnouncement['status'], StatusTone> = {
  PUBLISHED: 'success',
  SCHEDULED: 'info',
  DRAFT: 'neutral',
  EXPIRED: 'neutral',
  ARCHIVED: 'neutral',
};

const ARCHIVABLE = new Set<AnnouncementStatus>(['PUBLISHED', 'SCHEDULED', 'DRAFT']);
const ENDED = new Set<AnnouncementStatus>(['ARCHIVED', 'EXPIRED']);

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)_6.5rem_2rem]';

/** One line: "Published Jun 6 · Ended Jun 13", "Publishes Jun 20, 9:00 AM", "Created Jun 2". */
function scheduleLine(a: StaffAnnouncement): string {
  if (a.status === 'DRAFT') return `Created ${formatShortDate(a.createdAt)}`;
  const start =
    a.status === 'SCHEDULED' ? `Publishes ${formatDateTime(a.publishAt ?? a.createdAt)}` : `Published ${formatShortDate(a.publishAt ?? a.createdAt)}`;
  if (!a.expiresAt) return start;
  const ended = new Date(a.expiresAt).getTime() <= Date.now();
  return `${start} · ${ended ? 'Ended' : 'Ends'} ${formatShortDate(a.expiresAt)}`;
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
      <PageHeader
        title="Announcements"
        description="Create and broadcast announcements to your gym members."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Icon icon={addOutline} size={18} />
            New announcement
          </Button>
        }
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <SegmentedControl
          label="Status filter"
          value={tab}
          onChange={setTab}
          options={TABS.map((t) => ({
            value: t.value,
            label: `${t.label} · ${t.value === 'ALL' ? announcements.length : announcements.filter((a) => a.status === t.value).length}`,
          }))}
        />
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
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="text-sm font-medium text-foreground truncate">{a.title}</p>
                    {a.isPinned && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted">
                        <Icon icon={pinOutline} size={14} />
                        Pinned
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{a.content}</p>
                </div>
                <p className="text-sm text-muted-foreground truncate">{a.createdByUser.fullName}</p>
                <p className="text-xs text-muted-foreground">{scheduleLine(a)}</p>
                {/* Under the title when the row stacks. */}
                <div className="-order-1 md:order-none">
                  <StatusPill tone={STATUS_TONE[a.status] ?? 'neutral'}>{enumLabel(a.status)}</StatusPill>
                </div>
                <div className="flex md:justify-end">
                  <RowActionsMenu className="max-sm:h-control max-sm:w-11" label={`Actions for ${a.title}`} actions={actionsFor(a)} />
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
