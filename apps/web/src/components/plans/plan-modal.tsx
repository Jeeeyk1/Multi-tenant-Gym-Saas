'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Dialog } from '@gym-saas/ui';
import { createPlan, updatePlan } from '@/lib/actions/plans';
import { useToast } from '@/components/ui/toast-provider';
import {
  MAX_PLAN_DURATION_DAYS,
  MAX_PLAN_PRICE,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_NAME_MAX_LENGTH,
} from '@/lib/form-validation';
import type { MembershipPlan } from '@/types/api';

const PLAN_TYPES = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'ANNUAL', label: 'Annual' },
  { value: 'STUDENT', label: 'Student' },
  { value: 'WALK_IN', label: 'Walk-in' },
  { value: 'DAY_PASS', label: 'Day pass' },
  { value: 'CUSTOM', label: 'Custom' },
];

interface Props {
  gymId: string;
  plan?: MembershipPlan;
  onClose: () => void;
}

export function PlanModal({ gymId, plan, onClose }: Props) {
  const toast = useToast();
  const isEdit = !!plan;
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const fd = new FormData(e.currentTarget);
      const result = isEdit
        ? await updatePlan(gymId, plan.id, {}, fd)
        : await createPlan(gymId, {}, fd);

      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else {
        toast.success(isEdit ? 'Plan saved.' : 'Plan created.');
        setSuccess(true);
        closeTimer.current = setTimeout(onClose, 800);
      }
    } catch {
      const message = 'Could not save plan. Check your connection and try again.';
      setError(message);
      toast.error(message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title={isEdit ? 'Edit plan' : 'New membership plan'} dismissible={!isPending}>

        {success ? (
          <p className="text-center text-success font-medium py-6">
            ✓ Plan {isEdit ? 'updated' : 'created'} successfully
          </p>
        ) : (
          <form method="post" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Plan name <span className="text-destructive">*</span>
              </label>
              <input
                name="name"
                type="text"
                defaultValue={plan?.name}
                maxLength={PLAN_NAME_MAX_LENGTH}
                placeholder="e.g. Monthly Unlimited"
                required
                disabled={isPending}
                className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Type <span className="text-destructive">*</span>
              </label>
              <select
                name="type"
                defaultValue={plan?.type ?? ''}
                required
                disabled={isPending}
                className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
              >
                <option value="" disabled>Select type…</option>
                {PLAN_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Price (₱) <span className="text-destructive">*</span>
                </label>
                <input
                  name="price"
                  type="number"
                  min="0.01"
                  max={MAX_PLAN_PRICE}
                  step="0.01"
                  defaultValue={plan?.price}
                  placeholder="0.00"
                  required
                  disabled={isPending}
                  className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                  Duration (days) <span className="text-destructive">*</span>
                </label>
                <input
                  name="durationDays"
                  type="number"
                  min="1"
                  max={MAX_PLAN_DURATION_DAYS}
                  step="1"
                  defaultValue={plan?.durationDays}
                  placeholder="30"
                  required
                  disabled={isPending}
                  className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Description <span className="text-muted-foreground font-normal normal-case">(optional)</span>
              </label>
              <textarea
                name="description"
                rows={2}
                defaultValue={plan?.description ?? ''}
                maxLength={PLAN_DESCRIPTION_MAX_LENGTH}
                placeholder="Short description of what's included…"
                disabled={isPending}
                className="w-full bg-surface border border-border rounded-md px-3 py-2.5 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition resize-none"
              />
            </div>

            {error && (
              <div className="bg-destructive-bg border border-destructive rounded-md px-3 py-2">
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={onClose} disabled={isPending}>
                Cancel
              </Button>
              <Button type="submit" status={isPending ? 'loading' : 'idle'}>
                {isEdit ? 'Save changes' : 'Create plan'}
              </Button>
            </div>
          </form>
        )}
    </Dialog>
  );
}
