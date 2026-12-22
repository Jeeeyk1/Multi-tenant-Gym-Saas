'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { checkmarkOutline, closeOutline, cloudOfflineOutline, peopleOutline } from 'ionicons/icons';
import { EmptyState, Pagination, RowActionsMenu } from '@gym-saas/ui';
import { useToast } from '@/components/ui/toast-provider';
import { approveJoinRequest, declineJoinRequest } from '@/lib/actions/channels';
import { cn } from '@/lib/utils';
import type { JoinRequestPage, PendingJoinRequest } from '@/types/api';

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_10rem_2rem]';

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function JoinRequestsQueue({ gymId, result }: { gymId: string; result: JoinRequestPage | null }) {
  if (!result) {
    return (
      <EmptyState
        icon={cloudOfflineOutline}
        tone="error"
        title="Couldn't load join requests"
        message="Check your connection and refresh the page."
      />
    );
  }

  if (result.data.length === 0) {
    return (
      <EmptyState
        icon={peopleOutline}
        title="No requests to review"
        message="When a member asks to join a channel that needs approval, it shows up here."
      />
    );
  }

  const { meta } = result;
  return (
    <div className="space-y-4">
      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
          {['Person', 'Channel', 'Requested', ''].map((h) => (
            <p key={h} className="text-xs font-semibold text-muted-foreground">
              {h}
            </p>
          ))}
        </div>
        <ul className="divide-y divide-border">
          {result.data.map((request) => (
            <JoinRequestRow key={request.id} gymId={gymId} request={request} />
          ))}
        </ul>
      </div>
      {meta.totalPages > 1 && (
        <Pagination
          page={meta.page}
          pages={meta.totalPages}
          total={meta.total}
          pageSize={meta.limit}
          hrefFor={(p) => `/dashboard/chat/requests?page=${p}`}
          linkAs={Link}
          noun={{ one: 'request', other: 'requests' }}
        />
      )}
    </div>
  );
}

function JoinRequestRow({ gymId, request }: { gymId: string; request: PendingJoinRequest }) {
  const toast = useToast();
  const router = useRouter();

  async function run(action: () => Promise<{ error?: string }>, success: string) {
    try {
      const res = await action();
      if (res.error) toast.error(res.error);
      else {
        toast.success(success);
        router.refresh();
      }
    } catch {
      toast.error('Could not reach the server. Check your connection and try again.');
    }
  }

  const { user, channel } = request;

  return (
    <li className={cn('grid grid-cols-1 gap-2 md:gap-4 items-center px-5 py-3 hover:bg-hover transition-colors', COLUMNS)}>
      <p className="text-sm font-medium text-foreground truncate">{user.fullName}</p>
      <p className="text-sm text-foreground truncate">{channel.name}</p>
      <p className="text-sm text-muted-foreground whitespace-nowrap">{formatWhen(request.createdAt)}</p>
      <div className="flex md:justify-end">
        <RowActionsMenu
          label={`Actions for ${user.fullName}'s request to join ${channel.name}`}
          actions={[
            {
              id: 'approve',
              label: 'Approve',
              icon: checkmarkOutline,
              onSelect: () => run(() => approveJoinRequest(gymId, request.id), `${user.fullName} added to ${channel.name}.`),
            },
            {
              id: 'decline',
              label: 'Decline',
              icon: closeOutline,
              destructive: true,
              onSelect: () => run(() => declineJoinRequest(gymId, request.id), 'Request declined.'),
            },
          ]}
        />
      </div>
    </li>
  );
}
