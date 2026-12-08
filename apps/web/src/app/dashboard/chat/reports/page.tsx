import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { api } from '@/lib/api';
import { ReportsQueue } from '@/components/chat/reports-queue';
import type { ReportQueuePage } from '@/types/api';

export const metadata: Metadata = { title: 'Reported messages' };

const PAGE_SIZE = 20;

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function ChatReportsPage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('chat.manage')) redirect('/dashboard');

  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1);

  let result: ReportQueuePage | null = null;
  try {
    result = await api.get<ReportQueuePage>(`/gyms/${user.gymId}/chat/reports?page=${page}&limit=${PAGE_SIZE}`);
  } catch {
    result = null;
  }

  return (
    <div className="p-8 space-y-6">
      <Link href="/dashboard/chat" className="text-sm text-primary hover:underline">
        ← Community chat
      </Link>
      <div>
        <h1 className="text-3xl font-bold text-foreground">Reported messages</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Messages members reported in chat. Dismiss keeps the message; remove deletes it for everyone.
        </p>
      </div>
      <ReportsQueue gymId={user.gymId} result={result} />
    </div>
  );
}
