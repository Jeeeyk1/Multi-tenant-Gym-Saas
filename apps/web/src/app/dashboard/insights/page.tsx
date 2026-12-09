import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { InsightsChatClient } from '@/components/insights/chat-client';
import { AssistantHelp } from '@/components/insights/assistant-help';
import { getOr } from '@/lib/api';
import type { AiUsageView } from '@/types/api';

export const metadata: Metadata = { title: 'AI assistant' };

export default async function InsightsPage() {
  const user = await getSessionUser();
  if (!user) return null;

  if (!user.permissions.includes('insights.query')) {
    redirect('/dashboard');
  }

  const usage = await getOr<AiUsageView, null>(`/gyms/${user.gymId}/insights/usage`, null);
  const canAskRevenue = usage?.canAskRevenue ?? false;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="border-b border-border px-6 py-4 shrink-0">
        <div className="flex items-center gap-1.5">
          <h1 className="text-xl font-semibold text-foreground">AI assistant</h1>
          <AssistantHelp canAskRevenue={canAskRevenue} />
        </div>
        <p className="text-sm text-muted-foreground mt-0.5">
          Ask questions about your gym: members, check-ins{canAskRevenue ? ', revenue' : ''} and trends.
        </p>
      </div>

      <div className="flex-1 min-h-0">
        <InsightsChatClient gymId={user.gymId} initialUsage={usage} />
      </div>
    </div>
  );
}
