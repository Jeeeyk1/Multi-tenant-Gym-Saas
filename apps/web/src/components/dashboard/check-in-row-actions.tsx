'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { logOutOutline, personOutline } from 'ionicons/icons';
import { Button, RowActionsMenu } from '@gym-saas/ui';
import { checkOutMember } from '@/lib/actions/checkins';
import { useToast } from '@/components/ui/toast-provider';

interface Props {
  gymId: string;
  checkinId: string;
  memberId: string;
  memberName: string;
}

/**
 * Check-out on an active check-in row: a ⋮ menu from `sm` up. On phones a 32 px menu is too small to tap, so it is a
 * Check out button, and the member's name link covers View member.
 */
export function CheckInRowActions({ gymId, checkinId, memberId, memberName }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [checkingOut, setCheckingOut] = useState(false);

  async function handleCheckOut() {
    try {
      await checkOutMember(gymId, checkinId);
      toast.success(`${memberName} checked out.`);
    } catch {
      toast.error('Check-out failed. Please try again.');
    }
  }

  async function handlePhoneCheckOut() {
    setCheckingOut(true);
    await handleCheckOut();
    setCheckingOut(false);
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        className="relative h-control sm:hidden"
        status={checkingOut ? 'loading' : 'idle'}
        onClick={handlePhoneCheckOut}
        aria-label={`Check out ${memberName}`}
      >
        Check out
      </Button>
      <RowActionsMenu
        className="relative hidden sm:inline-flex"
        label={`Actions for ${memberName}`}
        actions={[
          { id: 'check-out', label: 'Check out', icon: logOutOutline, onSelect: handleCheckOut },
          { id: 'view', label: 'View member', icon: personOutline, onSelect: () => router.push(`/dashboard/members/${memberId}`) },
        ]}
      />
    </>
  );
}
