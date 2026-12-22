import type { Metadata } from 'next';
import Link from 'next/link';
import { PageContainer, PageHeader } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { ReportsQueue } from '@/components/chat/reports-queue';
import { pageFromParam, redirectPastLastPage } from '@/lib/pagination';
import type { ReportQueuePage } from '@/types/api';

export const metadata: Metadata = { title: 'Reported messages' };

const PAGE_SIZE = 20;

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function ChatReportsPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('chat.manage')) redirectWithoutAccess('/dashboard/chat/reports');

  const { page: pageParam } = await searchParams;
  const page = pageFromParam(pageParam);

  let result: ReportQueuePage | null = null;
  try {
    result = await api.get<ReportQueuePage>(`/gyms/${user.gymId}/chat/reports?page=${page}&limit=${PAGE_SIZE}`);
  } catch {
    result = null;
  }
  redirectPastLastPage(page, result?.meta, (p) => `/dashboard/chat/reports?page=${p}`);

  return (
    <PageContainer>
      <PageHeader
        title="Reported messages"
        description="Messages members reported in chat. Dismiss keeps the message; remove deletes it for everyone."
        back={{ href: '/dashboard/chat', label: 'Chat' }}
        linkAs={Link}
      />
      <ReportsQueue gymId={user.gymId} result={result} />
    </PageContainer>
  );
}
