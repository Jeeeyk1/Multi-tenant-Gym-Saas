import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { StaffClient } from '@/components/staff/staff-client';
import { StaffRole } from '@gym-saas/contracts';
import type { StaffListEntry, StaffMember, StaffInvitation, GymRole } from '@/types/api';
import { PageContainer } from '@gym-saas/ui';

export const metadata: Metadata = { title: 'Staff' };

export default async function StaffPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('staff.manage')) redirectWithoutAccess('/dashboard/staff');

  const [entries, roles] = await Promise.all([
    api.get<StaffListEntry[]>(`/gyms/${user.gymId}/staff`).catch(() => [] as StaffListEntry[]),
    api.get<GymRole[]>(`/gyms/${user.gymId}/staff/roles`).catch(() => [] as GymRole[]),
  ]);
  const staff = entries.filter((e): e is StaffMember => e.kind === 'STAFF');
  const invitations = entries.filter((e): e is StaffInvitation => e.kind === 'INVITATION');

  return (
    <PageContainer>
      <StaffClient
        gymId={user.gymId}
        staff={staff}
        invitations={invitations}
        roles={roles}
        canGrantOwner={user.roles.includes(StaffRole.OWNER)}
        currentUserId={user.id}
      />
    </PageContainer>
  );
}
