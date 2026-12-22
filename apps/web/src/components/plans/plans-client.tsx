'use client';

import { useState } from 'react';
import { addOutline, banOutline, checkmarkCircleOutline, createOutline, documentTextOutline } from 'ionicons/icons';
import { Button, EmptyState, Icon, PageHeader, RowActionsMenu, StatusPill, type RowAction } from '@gym-saas/ui';
import { cn, formatPeso } from '@/lib/utils';
import { togglePlanActive } from '@/lib/actions/plans';
import { useToast } from '@/components/ui/toast-provider';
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

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_6rem_8rem_6.5rem_2rem]';

interface Props {
  gymId: string;
  plans: MembershipPlan[];
  /** Create, edit and (de)activate. Without it the page is read-only. */
  canManage: boolean;
}

export function PlansClient({ gymId, plans, canManage }: Props) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<MembershipPlan | null>(null);

  const active = plans.filter((p) => p.isActive);
  const inactive = plans.filter((p) => !p.isActive);

  return (
    <>
      <PageHeader
        title="Plans"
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

      {plans.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface">
          <EmptyState
            icon={documentTextOutline}
            title="No plans yet"
            message={canManage ? 'Create a plan so members can join and renew on it.' : 'Your gym owner adds the plans members can join.'}
            action={
              canManage ? (
                <Button variant="secondary" size="sm" onClick={() => setCreateOpen(true)}>
                  New plan
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-surface">
          <div className={cn('hidden gap-4 border-b border-border px-5 py-3 md:grid', COLUMNS)}>
            {['Plan', 'Type', 'Duration', 'Price', 'Status', ''].map((h) => (
              <p key={h} className="text-xs font-semibold text-muted-foreground">
                {h}
              </p>
            ))}
          </div>
          <ul className="divide-y divide-border">
            {[...active, ...inactive].map((p) => (
              <PlanRow key={p.id} gymId={gymId} plan={p} canManage={canManage} onEdit={() => setEditPlan(p)} />
            ))}
          </ul>
        </div>
      )}

      {createOpen && <PlanModal gymId={gymId} onClose={() => setCreateOpen(false)} />}
      {editPlan && <PlanModal gymId={gymId} plan={editPlan} onClose={() => setEditPlan(null)} />}
    </>
  );
}

function PlanRow({
  gymId,
  plan,
  canManage,
  onEdit,
}: {
  gymId: string;
  plan: MembershipPlan;
  canManage: boolean;
  onEdit: () => void;
}) {
  const toast = useToast();

  async function setActive(isActive: boolean) {
    try {
      const result = await togglePlanActive(gymId, plan.id, isActive);
      if (result.error) toast.error(result.error);
      else toast.success(`${plan.name} ${isActive ? 'activated' : 'deactivated'}.`);
    } catch {
      toast.error('Could not update plan. Check your connection and try again.');
    }
  }

  const actions: RowAction[] = canManage
    ? [
        { id: 'edit', label: 'Edit', icon: createOutline, onSelect: onEdit },
        plan.isActive
          ? {
              id: 'deactivate',
              label: 'Deactivate',
              icon: banOutline,
              destructive: true,
              confirm: {
                title: `Deactivate ${plan.name}?`,
                message: "It won't be offered for new members or renewals.",
                confirmLabel: 'Deactivate',
                variant: 'destructive',
              },
              onSelect: () => setActive(false),
            }
          : { id: 'activate', label: 'Activate', icon: checkmarkCircleOutline, onSelect: () => setActive(true) },
      ]
    : [];

  return (
    <li className={cn('grid grid-cols-1 items-center gap-2 px-5 py-3 transition-colors hover:bg-hover md:gap-4', COLUMNS)}>
      <div className="order-first min-w-0 md:order-none">
        <p className="truncate text-sm font-medium text-foreground">{plan.name}</p>
        {plan.description && <p className="truncate text-xs text-muted-foreground">{plan.description}</p>}
      </div>
      <p className="text-sm text-muted-foreground">{TYPE_LABELS[plan.type] ?? plan.type}</p>
      <p className="tabular text-sm text-muted-foreground">
        {plan.durationDays} day{plan.durationDays !== 1 ? 's' : ''}
      </p>
      <p className="tabular text-sm font-semibold text-foreground">{formatPeso(plan.price)}</p>
      {/* Under the name when the row stacks. */}
      <div className="-order-1 md:order-none">
        <StatusPill tone={plan.isActive ? 'success' : 'neutral'}>{plan.isActive ? 'Active' : 'Inactive'}</StatusPill>
      </div>
      <div className="flex md:justify-end">
        <RowActionsMenu label={`Actions for ${plan.name}`} actions={actions} />
      </div>
    </li>
  );
}
