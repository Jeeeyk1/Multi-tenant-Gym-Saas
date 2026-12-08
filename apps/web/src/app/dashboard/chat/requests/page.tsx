import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { JoinRequestsQueue } from '@/components/chat/join-requests-queue';
import type { JoinRequestPage } from '@/types/api';

export const metadata: Metadata = { title: 'Join requests' };

const PAGE_SIZE = 20;

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function ChannelJoinRequestsPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('chat.channels.manage')) redirect('/dashboard');

  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1);

  let result: JoinRequestPage | null = null;
  try {
    result = await api.get<JoinRequestPage>(`/gyms/${user.gymId}/channels/join-requests?page=${page}&limit=${PAGE_SIZE}`);
  } catch {
    result = null;
  }

  return (
    <div className="p-8 space-y-6">
      <Link href="/dashboard/chat" className="text-sm text-primary hover:underline">
        ← Community chat
      </Link>
      <div>
        <h1 className="text-3xl font-bold text-foreground">Join requests</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Members asking to join channels that need approval. A declined member can ask again.
        </p>
      </div>
      <JoinRequestsQueue gymId={user.gymId} result={result} />
    </div>
  );
}
