'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { checkmarkCircleOutline } from 'ionicons/icons';
import { Button, Dialog, Icon } from '@gym-saas/ui';
import { renewMember } from '@/lib/actions/members';
import { MAX_RENEWAL_AMOUNT } from '@/lib/form-validation';
import { formatPeso } from '@/lib/utils';
import { useToast } from '@/components/ui/toast-provider';
import type { MembershipPlan } from '@/types/api';

/** How long "Renewed" stays on screen before the dialog closes. */
const SUCCESS_MS = 1000;

export interface RenewTarget {
  id: string;
  fullName: string;
  membershipPlan: { id: string; price: string } | null;
}

interface Props {
  gymId: string;
  member: RenewTarget;
  plans: MembershipPlan[];
  onClose: () => void;
}

/** Records a renewal for one member. Mount it to open it; it refreshes the page once the renewal is saved. */
export function RenewDialog({ gymId, member, plans, onClose }: Props) {
  const toast = useToast();
  const router = useRouter();
  const activePlans = plans.filter((p) => p.isActive);
  // The current plan preselected when it's still offered; otherwise "Keep current plan".
  const initialPlanId = activePlans.find((p) => p.id === member.membershipPlan?.id)?.id ?? '';

  /** A suggestion staff can change: the chosen plan's price, or the current plan's when it's kept. */
  function planPrice(planId: string): string {
    const price = planId ? activePlans.find((p) => p.id === planId)?.price : member.membershipPlan?.price;
    // Number(): Decimal prices arrive from the API as strings.
    return price === undefined ? '' : Number(price).toFixed(2);
  }

  const [planId, setPlanId] = useState(initialPlanId);
  const [amount, setAmount] = useState(() => planPrice(initialPlanId));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [renewed, setRenewed] = useState(false);

  useEffect(() => {
    if (!renewed) return;
    const timer = setTimeout(onClose, SUCCESS_MS);
    return () => clearTimeout(timer);
  }, [renewed, onClose]);

  function choosePlan(id: string) {
    setPlanId(id);
    setAmount(planPrice(id));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await renewMember(gymId, member.id, {}, new FormData(e.currentTarget));
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      setRenewed(true);
      toast.success(`${member.fullName}'s membership is renewed.`);
      router.refresh();
    } catch {
      const message = 'Could not renew membership. Check your connection and try again.';
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title="Renew membership" description={member.fullName} size="sm" dismissible={!pending}>
      {renewed ? (
        <p role="status" className="flex items-center justify-center gap-2 py-4 font-medium text-success">
          <Icon icon={checkmarkCircleOutline} size={20} />
          Renewed
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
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
                value={planId}
                onChange={(e) => choosePlan(e.target.value)}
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
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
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

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" status={pending ? 'loading' : 'idle'}>
              Confirm renewal
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
