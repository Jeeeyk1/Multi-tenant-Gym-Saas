'use client';

import { useRouter } from 'next/navigation';
import { logOutOutline, personOutline } from 'ionicons/icons';
import { RowActionsMenu } from '@gym-saas/ui';
import { checkOutMember } from '@/lib/actions/checkins';
import { useToast } from '@/components/ui/toast-provider';

interface Props {
  gymId: string;
  checkinId: string;
  memberId: string;
  memberName: string;
}

/** The ⋮ menu on an active check-in row. */
export function CheckInRowActions({ gymId, checkinId, memberId, memberName }: Props) {
  const router = useRouter();
  const toast = useToast();

  async function handleCheckOut() {
    try {
      await checkOutMember(gymId, checkinId);
      toast.success(`${memberName} checked out.`);
    } catch {
      toast.error('Check-out failed. Please try again.');
    }
  }

  return (
    <RowActionsMenu
      label={`Actions for ${memberName}`}
      actions={[
        { id: 'check-out', label: 'Check out', icon: logOutOutline, onSelect: handleCheckOut },
        { id: 'view', label: 'View member', icon: personOutline, onSelect: () => router.push(`/dashboard/members/${memberId}`) },
      ]}
    />
  );
}
