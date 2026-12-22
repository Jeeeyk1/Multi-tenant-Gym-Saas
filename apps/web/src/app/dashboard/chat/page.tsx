import type { Metadata } from 'next';
import Link from 'next/link';
import { chevronBackOutline, cloudOfflineOutline } from 'ionicons/icons';
import { EmptyState, Icon, PageHeader, buttonClasses } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { getOr } from '@/lib/api';
import { ChatFeed } from '@/components/chat/chat-feed';
import { ChannelList } from '@/components/chat/channel-list';
import { equippedByUser } from '@/components/badges/equipped';
import { cn } from '@/lib/utils';
import type { ChannelView, ChatMessage, EquippedBadgeRow, JoinRequestPage, ReportQueuePage } from '@/types/api';

export const metadata: Metadata = { title: 'Chat' };

interface Props {
  searchParams: Promise<{ channel?: string }>;
}

export default async function CommunityChatPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('chat.manage')) redirectWithoutAccess('/dashboard/chat');
  const canManageChannels = user.permissions.includes('chat.channels.manage');

  const { channel: channelParam } = await searchParams;

  const [channels, archived, equippedRows, reportsPage, requestsPage] = await Promise.all([
    getOr<ChannelView[], null>(`/gyms/${user.gymId}/channels`, null),
    canManageChannels ? getOr<ChannelView[], null>(`/gyms/${user.gymId}/channels/archived`, null) : null,
    getOr<EquippedBadgeRow[]>(`/gyms/${user.gymId}/badges/equipped`, []),
    // Only the counts, for the Reports and Join requests buttons.
    getOr<ReportQueuePage, null>(`/gyms/${user.gymId}/chat/reports?limit=1`, null),
    canManageChannels ? getOr<JoinRequestPage, null>(`/gyms/${user.gymId}/channels/join-requests?limit=1`, null) : null,
  ]);
  const openReports = reportsPage?.meta.total ?? 0;
  const pendingRequests = requestsPage?.meta.total ?? 0;
  const equipped = equippedByUser(equippedRows);

  // An unknown or stale ?channel= falls back to General.
  const selected =
    channels?.find((c) => c.id === channelParam) ??
    archived?.find((c) => c.id === channelParam) ??
    channels?.find((c) => c.isDefault) ??
    null;

  const messages = selected
    ? await getOr<ChatMessage[]>(`/gyms/${user.gymId}/conversations/${selected.id}/messages?limit=100`, [])
    : [];

  return (
    <div className="flex flex-col h-full">
      <PageHeader
        title="Chat"
        description="Talk with your members in the gym's channels, and review what they report."
        className="shrink-0 border-b border-border p-4 sm:px-8 sm:pt-8 sm:pb-6"
        actions={
          <>
            {canManageChannels && (
              <Link href="/dashboard/chat/requests" className={buttonClasses('secondary', 'md')}>
                {pendingRequests > 0 ? `Join requests · ${pendingRequests}` : 'Join requests'}
              </Link>
            )}
            <Link href="/dashboard/chat/reports" className={buttonClasses('secondary', 'md')}>
              {openReports > 0 ? `Reports · ${openReports}` : 'Reports'}
            </Link>
          </>
        }
      />

      {!channels || !selected ? (
        <div className="flex-1 flex items-center justify-center">
          <EmptyState
            icon={cloudOfflineOutline}
            tone="error"
            title="Couldn't load chat channels"
            message="Check your connection and refresh the page."
          />
        </div>
      ) : (
        // On phones the channel list and the conversation are two views: the list until a channel is opened.
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          <aside
            className={cn(
              'overflow-y-auto md:block md:w-64 md:shrink-0 md:border-r md:border-border',
              channelParam ? 'hidden' : 'flex-1 md:flex-none',
            )}
          >
            <ChannelList
              gymId={user.gymId}
              channels={channels}
              archived={archived}
              selectedId={selected.id}
              canManage={canManageChannels}
            />
          </aside>
          <div className={cn('flex-1 min-h-0 min-w-0 flex-col md:flex', channelParam ? 'flex' : 'hidden')}>
            <Link
              href="/dashboard/chat"
              className="flex min-h-control shrink-0 items-center gap-1 border-b border-border px-4 text-label text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring md:hidden"
            >
              <Icon icon={chevronBackOutline} size={16} />
              Channels
              <span className="ml-auto truncate pl-3 text-sm font-semibold text-foreground">{selected.name}</span>
            </Link>
            <div className="flex-1 min-h-0">
              <ChatFeed
                key={selected.id}
                gymId={user.gymId}
                conversationId={selected.id}
                initialMessages={messages}
                currentUserId={user.id}
                equippedBadges={equipped}
                archived={selected.archived}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
