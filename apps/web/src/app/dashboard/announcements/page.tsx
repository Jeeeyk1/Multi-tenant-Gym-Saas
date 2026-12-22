import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { AnnouncementsClient } from '@/components/announcements/announcements-client';
import type { StaffAnnouncement } from '@/types/api';
import { PageContainer } from '@gym-saas/ui';

export const metadata: Metadata = { title: 'Announcements' };

export default async function AnnouncementsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('announcements.manage')) redirectWithoutAccess('/dashboard/announcements');

  const announcements = await api
    .get<StaffAnnouncement[]>(`/gyms/${user.gymId}/announcements`)
    .catch(() => [] as StaffAnnouncement[]);

  // Pinned first, then by createdAt desc
  const sorted = [...announcements].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return (
    <PageContainer>
      <AnnouncementsClient gymId={user.gymId} announcements={sorted} />
    </PageContainer>
  );
}
