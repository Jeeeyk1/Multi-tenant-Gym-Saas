import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cloudOfflineOutline } from 'ionicons/icons';
import { EmptyState, PageHeader, buttonClasses } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { getOr } from '@/lib/api';
import { ChatFeed } from '@/components/chat/chat-feed';
import { ChannelList } from '@/components/chat/channel-list';
import { equippedByUser } from '@/components/badges/equipped';
import type { ChannelView, ChatMessage, EquippedBadgeRow, JoinRequestPage, ReportQueuePage } from '@/types/api';

export const metadata: Metadata = { title: 'Chat' };

interface Props {
  searchParams: Promise<{ channel?: string }>;
}

export default async function CommunityChatPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('chat.manage')) redirect('/dashboard');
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
        title="Community chat"
        description="Gym community channels · staff moderation enabled"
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
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          <aside className="shrink-0 max-h-56 overflow-y-auto border-b border-border md:max-h-none md:w-64 md:border-b-0 md:border-r">
            <ChannelList
              gymId={user.gymId}
              channels={channels}
              archived={archived}
              selectedId={selected.id}
              canManage={canManageChannels}
            />
          </aside>
          <div className="flex-1 min-h-0 min-w-0">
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
      )}
    </div>
  );
}
