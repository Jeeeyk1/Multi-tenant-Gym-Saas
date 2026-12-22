import type { Metadata } from 'next';
import { PageHeader } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { InsightsChatClient } from '@/components/insights/chat-client';
import { AssistantHelp } from '@/components/insights/assistant-help';
import { getOr } from '@/lib/api';
import type { AiUsageView } from '@/types/api';

export const metadata: Metadata = { title: 'AI assistant' };

export default async function InsightsPage() {
  const user = await getSessionUser();
  if (!user) return null;

  if (!user.permissions.includes('insights.query')) {
    redirectWithoutAccess('/dashboard/insights');
  }

  const usage = await getOr<AiUsageView, null>(`/gyms/${user.gymId}/insights/usage`, null);
  const canAskRevenue = usage?.canAskRevenue ?? false;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <PageHeader
        title="AI assistant"
        titleAddon={<AssistantHelp canAskRevenue={canAskRevenue} />}
        description={`Ask questions about your gym: members, check-ins${canAskRevenue ? ', revenue' : ''} and trends.`}
        className="shrink-0 border-b border-border p-4 sm:px-8 sm:pt-8 sm:pb-6"
      />

      <div className="flex-1 min-h-0">
        <InsightsChatClient gymId={user.gymId} initialUsage={usage} />
      </div>
    </div>
  );
}
