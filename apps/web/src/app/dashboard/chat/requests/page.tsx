import type { Metadata } from 'next';
import Link from 'next/link';
import { PageContainer, PageHeader } from '@gym-saas/ui';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { JoinRequestsQueue } from '@/components/chat/join-requests-queue';
import { pageFromParam, redirectPastLastPage } from '@/lib/pagination';
import type { JoinRequestPage } from '@/types/api';

export const metadata: Metadata = { title: 'Join requests' };

const PAGE_SIZE = 20;

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function ChannelJoinRequestsPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('chat.channels.manage')) redirectWithoutAccess('/dashboard/chat/requests');

  const { page: pageParam } = await searchParams;
  const page = pageFromParam(pageParam);

  let result: JoinRequestPage | null = null;
  try {
    result = await api.get<JoinRequestPage>(`/gyms/${user.gymId}/channels/join-requests?page=${page}&limit=${PAGE_SIZE}`);
  } catch {
    result = null;
  }
  redirectPastLastPage(page, result?.meta, (p) => `/dashboard/chat/requests?page=${p}`);

  return (
    <PageContainer>
      <PageHeader
        title="Join requests"
        description="Members asking to join channels that need approval. A declined member can ask again."
        back={{ href: '/dashboard/chat', label: 'Chat' }}
        linkAs={Link}
      />
      <JoinRequestsQueue gymId={user.gymId} result={result} />
    </PageContainer>
  );
}
