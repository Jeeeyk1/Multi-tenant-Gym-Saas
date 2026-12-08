'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { addOutline, archiveOutline, arrowUndoOutline, chevronForwardOutline, createOutline, lockClosedOutline } from 'ionicons/icons';
import { Button, Icon, RowActionsMenu, type RowAction } from '@gym-saas/ui';
import { useToast } from '@/components/ui/toast-provider';
import { archiveChannel, restoreChannel } from '@/lib/actions/channels';
import { ChannelDialog } from '@/components/chat/channel-dialog';
import { cn } from '@/lib/utils';
import type { ChannelView } from '@/types/api';

interface Props {
  gymId: string;
  channels: ChannelView[];
  /** null when the person can't manage channels (or the list failed to load). */
  archived: ChannelView[] | null;
  selectedId: string;
  canManage: boolean;
}

const MAX_UNREAD_SHOWN = 99;

type DialogState = { mode: 'create' } | { mode: 'edit'; channel: ChannelView } | null;

/** The channel switcher beside the chat feed. Managers also create, edit, archive and restore channels here. */
export function ChannelList({ gymId, channels, archived, selectedId, canManage }: Props) {
  const toast = useToast();
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [showArchived, setShowArchived] = useState(() => archived?.some((c) => c.id === selectedId) ?? false);

  async function run(action: () => Promise<{ error?: string }>, success: string, after: () => void) {
    try {
      const res = await action();
      if (res.error) toast.error(res.error);
      else {
        toast.success(success);
        after();
      }
    } catch {
      toast.error('Could not reach the server. Check your connection and try again.');
    }
  }

  function actionsFor(channel: ChannelView): RowAction[] {
    if (channel.archived) {
      return [
        {
          id: 'restore',
          label: 'Restore',
          icon: arrowUndoOutline,
          onSelect: () => run(() => restoreChannel(gymId, channel.id), `${channel.name} restored.`, () => router.refresh()),
        },
      ];
    }
    const edit: RowAction = { id: 'edit', label: 'Edit', icon: createOutline, onSelect: () => setDialog({ mode: 'edit', channel }) };
    if (channel.isDefault) return [edit];
    return [
      edit,
      {
        id: 'archive',
        label: 'Archive',
        icon: archiveOutline,
        destructive: true,
        confirm: {
          title: `Archive ${channel.name}?`,
          message:
            'Members lose access to the channel and it disappears from their list. Staff can still read its history, and you can restore it later.',
          confirmLabel: 'Archive',
          variant: 'destructive',
        },
        onSelect: () =>
          run(() => archiveChannel(gymId, channel.id), `${channel.name} archived.`, () => {
            if (channel.id === selectedId) router.push('/dashboard/chat');
            else router.refresh();
          }),
      },
    ];
  }

  return (
    <nav aria-label="Channels" className="flex flex-col gap-3 p-3">
      <div className="flex items-center justify-between gap-2 px-2">
        <h2 className="text-xs font-semibold text-muted-foreground">Channels</h2>
        {canManage && (
          <Button variant="ghost" size="sm" icon={addOutline} onClick={() => setDialog({ mode: 'create' })}>
            New channel
          </Button>
        )}
      </div>

      <ul className="space-y-0.5">
        {channels.map((channel) => (
          <ChannelRow
            key={channel.id}
            channel={channel}
            selected={channel.id === selectedId}
            actions={canManage ? actionsFor(channel) : null}
          />
        ))}
      </ul>

      {archived && archived.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            aria-expanded={showArchived}
            className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <Icon icon={chevronForwardOutline} size={14} className={cn('transition-transform', showArchived && 'rotate-90')} />
            Archived · {archived.length}
          </button>
          {showArchived && (
            <ul className="mt-0.5 space-y-0.5">
              {archived.map((channel) => (
                <ChannelRow key={channel.id} channel={channel} selected={channel.id === selectedId} actions={actionsFor(channel)} />
              ))}
            </ul>
          )}
        </div>
      )}

      {dialog && (
        <ChannelDialog
          gymId={gymId}
          channel={dialog.mode === 'edit' ? dialog.channel : undefined}
          onClose={() => setDialog(null)}
        />
      )}
    </nav>
  );
}

function ChannelRow({ channel, selected, actions }: { channel: ChannelView; selected: boolean; actions: RowAction[] | null }) {
  // The open channel is marked read, so its count would only be stale.
  const unread = selected ? 0 : channel.unreadCount;
  const members = `${channel.memberCount} ${channel.memberCount === 1 ? 'member' : 'members'}`;

  return (
    <li className={cn('group flex items-center gap-1 rounded-md transition-colors', selected ? 'bg-nav-active' : 'hover:bg-hover')}>
      <Link
        href={`/dashboard/chat?channel=${channel.id}`}
        aria-current={selected ? 'page' : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <div className="min-w-0 flex-1">
          <p className={cn('flex items-center gap-1.5 text-sm font-medium', selected ? 'text-nav-active-foreground' : 'text-foreground')}>
            <span className="truncate">{channel.name}</span>
            {channel.requiresApproval && <Icon icon={lockClosedOutline} size={12} label="Needs approval to join" className="text-muted-foreground" />}
          </p>
          <p className="text-xs text-muted-foreground truncate">
            {channel.archived ? `Archived · ${members}` : members}
          </p>
        </div>
        {unread > 0 && (
          <span className="shrink-0 rounded-pill bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">
            <span className="sr-only">Unread messages: </span>
            {unread > MAX_UNREAD_SHOWN ? `${MAX_UNREAD_SHOWN}+` : unread}
          </span>
        )}
      </Link>
      {actions && <RowActionsMenu label={`Actions for ${channel.name}`} actions={actions} className="mr-1 shrink-0" />}
    </li>
  );
}
