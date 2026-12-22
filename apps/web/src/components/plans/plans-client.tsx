'use client';

import { useState } from 'react';
import { addOutline } from 'ionicons/icons';
import { Button, Icon, PageHeader } from '@gym-saas/ui';
import { cn, formatPeso } from '@/lib/utils';
import { togglePlanActive } from '@/lib/actions/plans';
import { useToast } from '@/components/ui/toast-provider';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { PlanModal } from './plan-modal';
import type { MembershipPlan } from '@/types/api';

const TYPE_LABELS: Record<string, string> = {
  MONTHLY: 'Monthly',
  ANNUAL: 'Annual',
  STUDENT: 'Student',
  WALK_IN: 'Walk-in',
  DAY_PASS: 'Day pass',
  CUSTOM: 'Custom',
};

interface Props {
  gymId: string;
  plans: MembershipPlan[];
  /** Create, edit and (de)activate. Without it the page is read-only. */
  canManage: boolean;
}

export function PlansClient({ gymId, plans, canManage }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  const [createOpen, setCreateOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<MembershipPlan | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function handleToggle(plan: MembershipPlan) {
    if (plan.isActive) {
      const ok = await confirm({
        title: `Deactivate ${plan.name}?`,
        message: "It won't be offered for new members or renewals.",
        confirmLabel: 'Deactivate',
        variant: 'destructive',
      });
      if (!ok) return;
    }
    setTogglingId(plan.id);
    try {
      const result = await togglePlanActive(gymId, plan.id, !plan.isActive);
      if (result.error) toast.error(result.error);
      else toast.success(`${plan.name} ${plan.isActive ? 'deactivated' : 'activated'}.`);
    } catch {
      toast.error('Could not update plan. Check your connection and try again.');
    } finally {
      setTogglingId(null);
    }
  }

  const active = plans.filter((p) => p.isActive);
  const inactive = plans.filter((p) => !p.isActive);

  return (
    <>
      <PageHeader
        title="Membership plans"
        description={
          <>
            <p>{canManage ? 'Define the plans members can enroll in.' : 'The plans members can enroll in. Ask your gym owner to add or change them.'}</p>
            <p>
              {active.length} active · {inactive.length} inactive
            </p>
          </>
        }
        actions={
          canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Icon icon={addOutline} size={18} />
              New plan
            </Button>
          ) : undefined
        }
      />

      {/* Plan cards */}
      {plans.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl p-12 text-center">
          <p className="text-sm text-muted-foreground">
            {canManage ? 'No plans yet. Create your first plan to get started.' : 'No plans yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active plans */}
          {active.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground mb-3">Active</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {active.map((p) => (
                  <PlanCard
                    key={p.id}
                    plan={p}
                    toggling={togglingId === p.id}
                    canManage={canManage}
                    onEdit={() => setEditPlan(p)}
                    onToggle={() => handleToggle(p)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Inactive plans */}
          {inactive.length > 0 && (
            <section>
              <p className="text-xs font-semibold text-muted-foreground mb-3">Inactive</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {inactive.map((p) => (
                  <PlanCard
                    key={p.id}
                    plan={p}
                    toggling={togglingId === p.id}
                    canManage={canManage}
                    onEdit={() => setEditPlan(p)}
                    onToggle={() => handleToggle(p)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modals */}
      {createOpen && <PlanModal gymId={gymId} onClose={() => setCreateOpen(false)} />}
      {editPlan && <PlanModal gymId={gymId} plan={editPlan} onClose={() => setEditPlan(null)} />}
    </>
  );
}

function PlanCard({
  plan,
  toggling,
  canManage,
  onEdit,
  onToggle,
}: {
  plan: MembershipPlan;
  toggling: boolean;
  canManage: boolean;
  onEdit: () => void;
  onToggle: () => void;
}) {
  return (
    <div className={cn('bg-surface border rounded-xl p-5 flex flex-col gap-3', plan.isActive ? 'border-border' : 'border-border/50 opacity-60')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">{plan.name}</p>
          <span className="inline-block text-xs text-muted-foreground border border-border rounded-pill px-2 py-0.5 mt-1 font-semibold">
            {TYPE_LABELS[plan.type] ?? plan.type}
          </span>
        </div>
        <p className="text-lg font-heading font-extrabold text-primary shrink-0">{formatPeso(plan.price)}</p>
      </div>

      <p className="text-sm text-muted-foreground">{plan.durationDays} day{plan.durationDays !== 1 ? 's' : ''}</p>

      {plan.description && (
        <p className="text-xs text-muted-foreground line-clamp-2">{plan.description}</p>
      )}

      {canManage && (
        <div className="flex gap-2 mt-auto pt-1">
          <button
            onClick={onEdit}
            className="bg-surface flex-1 text-xs font-semibold px-3 py-1.5 rounded-md border border-border text-foreground hover:text-foreground hover:border-foreground/30 transition hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            Edit
          </button>
          <button
            onClick={onToggle}
            disabled={toggling}
            className={cn(
              'flex-1 text-xs font-medium px-3 py-1.5 rounded-md border transition disabled:opacity-40',
              plan.isActive
                ? 'border-warning/40 text-warning hover:bg-warning/10'
                : 'border-success/40 text-success hover:bg-success/10',
            )}
          >
            {toggling ? '…' : plan.isActive ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      )}
    </div>
  );
}
