'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { checkmarkOutline, cloudOfflineOutline, flagOutline, trashOutline } from 'ionicons/icons';
import { EmptyState, Pagination, RowActionsMenu } from '@gym-saas/ui';
import { ReportReason } from '@gym-saas/contracts';
import { useToast } from '@/components/ui/toast-provider';
import { dismissReport, removeReportedMessage } from '@/lib/actions/chat';
import { cn, enumLabel } from '@/lib/utils';
import type { ReportQueuePage, ReportedMessage } from '@/types/api';

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)_8rem_2rem]';

const REASON_LABEL: Record<ReportReason, string> = {
  [ReportReason.SPAM]: 'Spam',
  [ReportReason.HARASSMENT]: 'Harassment',
  [ReportReason.HATE]: 'Hate speech',
  [ReportReason.SEXUAL]: 'Sexual content',
  [ReportReason.VIOLENCE]: 'Violence',
  [ReportReason.OTHER]: 'Other',
};

function reasonLabel(reason: string): string {
  return REASON_LABEL[reason as ReportReason] ?? enumLabel(reason);
}

/** "Spam ×2, Harassment", most common first. */
function reasonSummary(reports: ReportedMessage['reports']): string {
  const counts = new Map<string, number>();
  for (const r of reports) counts.set(r.reason, (counts.get(r.reason) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, n]) => (n > 1 ? `${reasonLabel(reason)} ×${n}` : reasonLabel(reason)))
    .join(', ');
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function ReportsQueue({ gymId, result }: { gymId: string; result: ReportQueuePage | null }) {
  if (!result) {
    return (
      <EmptyState
        icon={cloudOfflineOutline}
        tone="error"
        title="Couldn't load reports"
        message="Check your connection and refresh the page."
      />
    );
  }

  if (result.data.length === 0) {
    return (
      <EmptyState
        icon={flagOutline}
        title="No reports to review"
        message="When a member reports a chat message, it shows up here."
      />
    );
  }

  const { meta } = result;
  return (
    <div className="space-y-4">
      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
          {['Message', 'Author', 'Reports', 'Last reported', ''].map((h) => (
            <p key={h} className="text-xs font-semibold text-muted-foreground">
              {h}
            </p>
          ))}
        </div>
        <ul className="divide-y divide-border">
          {result.data.map((item) => (
            <ReportRow key={item.messageId} gymId={gymId} item={item} />
          ))}
        </ul>
      </div>
      {meta.totalPages > 1 && (
        <Pagination
          page={meta.page}
          pages={meta.totalPages}
          total={meta.total}
          pageSize={meta.limit}
          hrefFor={(p) => `/dashboard/chat/reports?page=${p}`}
          linkAs={Link}
          noun={{ one: 'message', other: 'messages' }}
        />
      )}
    </div>
  );
}

function ReportRow({ gymId, item }: { gymId: string; item: ReportedMessage }) {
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

  const reporters = item.reports.map((r) => r.reporter.fullName).join(', ');

  return (
    <li className={cn('grid grid-cols-1 gap-2 md:gap-4 items-center px-5 py-3 hover:bg-hover transition-colors', COLUMNS)}>
      <div className="min-w-0">
        {item.content ? (
          <p className="text-sm text-foreground break-words line-clamp-3">{item.content}</p>
        ) : (
          <p className="text-sm italic text-muted-foreground">This message was already deleted</p>
        )}
        <p className="text-xs text-muted-foreground mt-0.5">Sent {formatWhen(item.sentAt)}</p>
      </div>
      <p className="text-sm text-foreground truncate">{item.sender.fullName}</p>
      <div className="min-w-0" title={reporters ? `Reported by ${reporters}` : undefined}>
        <p className="text-sm text-foreground">
          {item.reportCount} {item.reportCount === 1 ? 'report' : 'reports'}
        </p>
        <p className="text-xs text-muted-foreground truncate">{reasonSummary(item.reports)}</p>
      </div>
      <p className="text-sm text-muted-foreground whitespace-nowrap">{formatWhen(item.latestReportAt)}</p>
      <div className="flex md:justify-end">
        <RowActionsMenu
          label={`Actions for the message from ${item.sender.fullName}`}
          actions={[
            {
              id: 'dismiss',
              label: 'Dismiss',
              icon: checkmarkOutline,
              onSelect: () => run(() => dismissReport(gymId, item.messageId), 'Report dismissed. The message stays.'),
            },
            {
              id: 'remove',
              label: 'Remove message',
              icon: trashOutline,
              destructive: true,
              confirm: {
                title: 'Remove this message?',
                message: `It's deleted for everyone in the chat and its reports are closed. This can't be undone.`,
                confirmLabel: 'Remove message',
                variant: 'destructive',
              },
              onSelect: () => run(() => removeReportedMessage(gymId, item.messageId), 'Message removed.'),
            },
          ]}
        />
      </div>
    </li>
  );
}
