'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MemberStatus } from '@gym-saas/contracts';
import { Button, Dialog } from '@gym-saas/ui';
import { suspendMember, reactivateMember, renewMember, removeMember } from '@/lib/actions/members';
import { MAX_RENEWAL_AMOUNT } from '@/lib/form-validation';
import { formatPeso } from '@/lib/utils';
import { useToast } from '@/components/ui/toast-provider';
import { useConfirm } from '@/components/ui/confirm-dialog';
import type { MemberDetail, MembershipPlan } from '@/types/api';

interface Props {
  member: MemberDetail;
  plans: MembershipPlan[];
  /** Which actions the signed-in staff member's permissions allow. */
  allowed: { renew: boolean; suspend: boolean; reactivate: boolean; remove: boolean };
}

export function MemberActions({ member, plans, allowed }: Props) {
  const toast = useToast();
  const router = useRouter();
  const confirm = useConfirm();

  const [actionPending, setActionPending] = useState<string | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewError, setRenewError] = useState<string | null>(null);
  const [renewPending, setRenewPending] = useState(false);
  const [renewSuccess, setRenewSuccess] = useState(false);

  const activePlans = plans.filter((p) => p.isActive);
  // The current plan preselected when it's still offered; otherwise "Keep current plan".
  const initialRenewPlanId = activePlans.find((p) => p.id === member.membershipPlan?.id)?.id ?? '';
  const [renewPlanId, setRenewPlanId] = useState(initialRenewPlanId);
  const [renewAmount, setRenewAmount] = useState('');

  /** A suggestion staff can change: the chosen plan's price, or the current plan's when it's kept. */
  function planPrice(planId: string): string {
    const price = planId ? activePlans.find((p) => p.id === planId)?.price : member.membershipPlan?.price;
    // Number(): Decimal prices arrive from the API as strings.
    return price === undefined ? '' : Number(price).toFixed(2);
  }

  function openRenew() {
    setRenewPlanId(initialRenewPlanId);
    setRenewAmount(planPrice(initialRenewPlanId));
    setRenewOpen(true);
    setRenewError(null);
    setRenewSuccess(false);
  }

  function chooseRenewPlan(planId: string) {
    setRenewPlanId(planId);
    setRenewAmount(planPrice(planId));
  }

  async function handleSuspend() {
    const ok = await confirm({
      title: 'Suspend member?',
      message: 'They will be blocked from checking in until reactivated.',
      confirmLabel: 'Suspend',
      variant: 'destructive',
    });
    if (!ok) return;
    setActionPending('suspend');
    try {
      const result = await suspendMember(member.gymId, member.id);
      if (result.error) toast.error(result.error);
      else toast.success('Member suspended.');
    } catch {
      toast.error('Could not suspend member. Check your connection and try again.');
    } finally {
      setActionPending(null);
    }
  }

  async function handleReactivate() {
    setActionPending('reactivate');
    try {
      const result = await reactivateMember(member.gymId, member.id);
      if (result.error) toast.error(result.error);
      else toast.success('Member reactivated.');
    } catch {
      toast.error('Could not reactivate member. Check your connection and try again.');
    } finally {
      setActionPending(null);
    }
  }

  async function handleRemove() {
    setActionPending('remove');
    try {
      const result = await removeMember(member.gymId, member.id);
      if (!result.error) {
        // Stay pending while navigating.
        toast.success('Member removed.');
        router.push('/dashboard/members');
        return;
      }
      toast.error(result.error);
    } catch {
      toast.error('Could not remove member. Check your connection and try again.');
    }
    setActionPending(null);
  }

  async function handleRenewSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRenewError(null);
    setRenewPending(true);
    try {
      const fd = new FormData(e.currentTarget);
      const result = await renewMember(member.gymId, member.id, {}, fd);
      if (result.error) {
        setRenewError(result.error);
        toast.error(result.error);
      } else {
        setRenewSuccess(true);
        toast.success('Membership renewed successfully.');
        setTimeout(() => {
          setRenewOpen(false);
          setRenewSuccess(false);
        }, 1000);
      }
    } catch {
      const message = 'Could not renew membership. Check your connection and try again.';
      setRenewError(message);
      toast.error(message);
    } finally {
      setRenewPending(false);
    }
  }

  const showSuspend = allowed.suspend && member.status === MemberStatus.ACTIVE;
  const showReactivate =
    allowed.reactivate && (member.status === MemberStatus.SUSPENDED || member.status === MemberStatus.EXPIRED);
  const isDeleted = member.status === MemberStatus.DELETED;
  if (!isDeleted && !allowed.renew && !showSuspend && !showReactivate && !allowed.remove) return null;

  const card = 'bg-surface border border-border rounded-xl p-5 space-y-2';
  const heading = <p className="text-xs font-semibold text-muted-foreground mb-3">Actions</p>;

  if (isDeleted) {
    // A deleted account is kept only for the gym's records; the API refuses changes to it.
    return (
      <div className={card}>
        {heading}
        <p className="text-sm text-muted-foreground">This member deleted their account. Their payment and attendance history is kept.</p>
      </div>
    );
  }

  return (
    <div className={card}>
      {heading}
      <div className="flex flex-wrap gap-3">
        {allowed.renew && (
          <button
            onClick={openRenew}
            className="px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground rounded-md hover:bg-primary-hover transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Renew membership
          </button>
        )}
        {showSuspend && (
          <button
            onClick={handleSuspend}
            disabled={!!actionPending}
            className="px-4 py-2 text-sm font-semibold bg-surface border border-warning/50 text-warning rounded-md hover:bg-warning-bg transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            {actionPending === 'suspend' ? 'Suspending…' : 'Suspend'}
          </button>
        )}
        {showReactivate && (
          <button
            onClick={handleReactivate}
            disabled={!!actionPending}
            className="px-4 py-2 text-sm font-semibold bg-surface border border-success/50 text-success rounded-md hover:bg-success-bg transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            {actionPending === 'reactivate' ? 'Reactivating…' : 'Reactivate'}
          </button>
        )}
        {allowed.remove && (
          <button
            onClick={() => setRemoveOpen(true)}
            disabled={!!actionPending}
            className="px-4 py-2 text-sm font-semibold bg-destructive text-destructive-foreground rounded-md hover:opacity-90 transition disabled:opacity-50 ml-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Remove member
          </button>
        )}
      </div>
      {removeOpen && (
        <Dialog
          open
          onClose={() => setRemoveOpen(false)}
          title="Remove member?"
          size="sm"
          footer={
            <>
              <Button variant="secondary" onClick={() => setRemoveOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={() => { setRemoveOpen(false); handleRemove(); }}>
                Yes, remove
              </Button>
            </>
          }
        >
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>
              This will permanently delete <strong className="text-foreground">{member.user.fullName}</strong>&apos;s membership, check-in history, and all associated data.
            </p>
            <p>
              If this is their only gym, their account will also be deleted and the email address <strong className="text-foreground">{member.user.email}</strong> can be reused.
            </p>
          </div>
        </Dialog>
      )}
      {renewOpen && (
        <Dialog open onClose={() => setRenewOpen(false)} title="Renew membership" size="sm" dismissible={!renewPending}>

            {renewSuccess ? (
              <p className="text-center text-success font-medium py-4">✓ Renewed successfully</p>
            ) : (
              <form onSubmit={handleRenewSubmit} className="space-y-4">
                {activePlans.length === 0 && !member.membershipPlan && (
                  <p className="text-sm text-muted-foreground">
                    This member doesn&apos;t have a plan yet, and your gym has no active plans. Add a plan on the Plans page first.
                  </p>
                )}
                {activePlans.length > 0 && (
                  <div>
                    <label htmlFor="r-planId" className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Plan{' '}
                      {member.membershipPlan ? (
                        <span className="text-muted-foreground font-normal normal-case">(optional)</span>
                      ) : (
                        <span className="text-destructive">*</span>
                      )}
                    </label>
                    <select
                      id="r-planId"
                      name="planId"
                      value={renewPlanId}
                      onChange={(e) => chooseRenewPlan(e.target.value)}
                      required={!member.membershipPlan}
                      className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
                    >
                      {member.membershipPlan ? (
                        <option value="">— Keep current plan —</option>
                      ) : (
                        <option value="" disabled>
                          Choose a plan
                        </option>
                      )}
                      {activePlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {p.durationDays}d · {formatPeso(p.price)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label htmlFor="r-amount" className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Amount paid (₱) <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="r-amount"
                    name="amountPaid"
                    type="number"
                    min="1"
                    max={MAX_RENEWAL_AMOUNT}
                    step="0.01"
                    placeholder="0.00"
                    value={renewAmount}
                    onChange={(e) => setRenewAmount(e.target.value)}
                    required
                    className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
                  />
                </div>
                <div>
                  <label htmlFor="r-method" className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Payment method <span className="text-muted-foreground font-normal normal-case">(optional)</span>
                  </label>
                  <input
                    id="r-method"
                    name="paymentMethod"
                    type="text"
                    placeholder="Cash, GCash, card…"
                    className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
                  />
                </div>
                <div>
                  <label htmlFor="r-notes" className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Notes <span className="text-muted-foreground font-normal normal-case">(optional)</span>
                  </label>
                  <textarea
                    id="r-notes"
                    name="notes"
                    rows={2}
                    placeholder="Any notes about this renewal…"
                    className="w-full bg-surface border border-border rounded-md px-3 py-2.5 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition resize-none"
                  />
                </div>

                {renewError && (
                  <p className="text-sm text-destructive">{renewError}</p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" onClick={() => setRenewOpen(false)} disabled={renewPending}>
                    Cancel
                  </Button>
                  <Button type="submit" status={renewPending ? 'loading' : 'idle'}>
                    Confirm renewal
                  </Button>
                </div>
              </form>
            )}
        </Dialog>
      )}
    </div>
  );
}
