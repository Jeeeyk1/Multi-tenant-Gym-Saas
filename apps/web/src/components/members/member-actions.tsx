'use client';

import { useCallback, useState } from 'react';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { enterOutline, pauseCircleOutline, playCircleOutline, refreshOutline, trashOutline } from 'ionicons/icons';
import { MemberStatus } from '@gym-saas/contracts';
import { Button, RowActionsMenu, type RowAction } from '@gym-saas/ui';
import { suspendMember, reactivateMember, removeMember } from '@/lib/actions/members';
import { checkInMember } from '@/lib/actions/checkins';
import { useToast } from '@/components/ui/toast-provider';
import { RenewDialog } from '@/components/renewals/renew-dialog';
import type { MemberDetail, MembershipPlan } from '@/types/api';

/** A redirect (or notFound) from a server action, which Next.js rejects the call with. */
function isNextNavigation(err: unknown): boolean {
  try {
    unstable_rethrow(err);
    return false;
  } catch {
    return true;
  }
}

interface Props {
  member: MemberDetail;
  plans: MembershipPlan[];
  /** The member has an open check-in, so they are in the gym now. */
  checkedIn: boolean;
  /** Which actions the signed-in staff member's permissions allow. The API checks them again. */
  allowed: { checkIn: boolean; renew: boolean; suspend: boolean; reactivate: boolean; remove: boolean };
}

/**
 * The member hub's header actions: Check in and Renew as buttons, then Suspend, Reactivate and Remove in a ⋮ menu.
 * Check in only shows for an active member; otherwise Renew is the main action.
 */
export function MemberActions({ member, plans, checkedIn, allowed }: Props) {
  const toast = useToast();
  const router = useRouter();
  const [checkingIn, setCheckingIn] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const closeRenew = useCallback(() => setRenewOpen(false), []);

  if (member.status === MemberStatus.DELETED) return null;

  const isActive = member.status === MemberStatus.ACTIVE;
  const showCheckIn = allowed.checkIn && isActive;

  async function handleCheckIn() {
    setCheckingIn(true);
    try {
      const result = await checkInMember(member.id);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`${member.user.fullName} is checked in.`);
      router.refresh();
    } catch {
      toast.error('Could not check in. Check your connection and try again.');
    } finally {
      setCheckingIn(false);
    }
  }

  async function run(action: () => Promise<{ error?: string }>, success: string) {
    const result = await action();
    if (result.error) toast.error(result.error);
    else toast.success(success);
  }

  const menu: RowAction[] = [];
  if (allowed.suspend && isActive) {
    menu.push({
      id: 'suspend',
      label: 'Suspend',
      icon: pauseCircleOutline,
      confirm: {
        title: 'Suspend member?',
        message: 'They will be blocked from checking in until reactivated.',
        confirmLabel: 'Suspend',
        variant: 'destructive',
      },
      onSelect: () => run(() => suspendMember(member.id), 'Member suspended.'),
    });
  }
  if (allowed.reactivate && (member.status === MemberStatus.SUSPENDED || member.status === MemberStatus.EXPIRED)) {
    menu.push({
      id: 'reactivate',
      label: 'Reactivate',
      icon: playCircleOutline,
      onSelect: () => run(() => reactivateMember(member.id), 'Member reactivated.'),
    });
  }
  if (allowed.remove) {
    menu.push({
      id: 'remove',
      label: 'Remove member',
      icon: trashOutline,
      destructive: true,
      confirm: {
        title: 'Remove member?',
        message: `This removes ${member.user.fullName} from your gym and deletes their profile, health, progress and chat data. Their payments and check-ins are kept without their name. If this is their only gym, their login is deleted too and ${member.user.email} can be used again.`,
        confirmLabel: 'Remove',
        variant: 'destructive',
      },
      onSelect: async () => {
        try {
          const result = await removeMember(member.id);
          toast.error(result.error);
        } catch (err) {
          // On success the action redirects to Members, which rejects this call; the router has already moved on.
          if (!isNextNavigation(err)) throw err;
          toast.success('Member removed.');
        }
      },
    });
  }

  if (!showCheckIn && !allowed.renew && menu.length === 0) return null;

  return (
    <>
      {showCheckIn && (
        <Button
          icon={enterOutline}
          onClick={handleCheckIn}
          status={checkingIn ? 'loading' : 'idle'}
          disabled={checkedIn}
        >
          {checkedIn ? 'In the gym' : 'Check in'}
        </Button>
      )}
      {allowed.renew && (
        <Button variant={showCheckIn ? 'secondary' : 'primary'} icon={refreshOutline} onClick={() => setRenewOpen(true)}>
          Renew
        </Button>
      )}
      <RowActionsMenu
        actions={menu}
        label={`More actions for ${member.user.fullName}`}
        className="h-control w-11 border border-border bg-surface"
      />
      {renewOpen && (
        <RenewDialog
          member={{ id: member.id, fullName: member.user.fullName, membershipPlan: member.membershipPlan }}
          plans={plans}
          onClose={closeRenew}
        />
      )}
    </>
  );
}
