'use client';

import { useState } from 'react';
import { Button, Dialog } from '@gym-saas/ui';
import { StaffRole } from '@gym-saas/contracts';
import { cn } from '@/lib/utils';
import { assignRole, removeRole } from '@/lib/actions/staff';
import { ROLE_DESCRIPTION, roleLabel } from '@/lib/roles';
import { useToast } from '@/components/ui/toast-provider';
import { useConfirm } from '@/components/ui/confirm-dialog';
import type { GymRole, StaffMember } from '@/types/api';

interface Props {
  gymId: string;
  member: StaffMember;
  roles: GymRole[];
  /** Only owners can grant or remove the owner role. */
  canGrantOwner: boolean;
  onClose: () => void;
}

/** Tick the roles a staff member should have. Save applies only what changed. */
export function EditRolesDialog({ gymId, member, roles, canGrantOwner, onClose }: Props) {
  const toast = useToast();
  const confirm = useConfirm();
  // Roles on the server, updated per change so a retry skips what landed.
  const [original] = useState(() => new Set(member.roles.map((r) => r.role.id)));
  const [saved, setSaved] = useState<Set<string>>(() => new Set(original));
  const [selected, setSelected] = useState<Set<string>>(() => new Set(saved));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(roleId: string) {
    setError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  }

  async function handleSave() {
    if (selected.size === 0) {
      setError('Pick at least one role.');
      return;
    }
    const toAdd = [...selected].filter((id) => !saved.has(id));
    const toRemove = [...saved].filter((id) => !selected.has(id));
    if (toAdd.length === 0 && toRemove.length === 0) {
      onClose();
      return;
    }
    if (toRemove.length > 0) {
      // Not member.roles: it misses roles added in this dialog.
      const names = roles.filter((r) => toRemove.includes(r.id)).map((r) => roleLabel(r.name));
      const ok = await confirm({
        title: `Remove ${new Intl.ListFormat('en', { type: 'conjunction' }).format(names)} from ${member.user.fullName}?`,
        message: `They lose ${names.length > 1 ? 'these roles' : 'this role'} the next time their sign-in refreshes.`,
        confirmLabel: 'Remove',
        variant: 'destructive',
      });
      if (!ok) return;
    }

    setPending(true);
    setError(null);
    // So a failure can say whether earlier changes landed.
    let landed = saved.size !== original.size || [...saved].some((id) => !original.has(id)) ? 1 : 0;
    const fail = (message: string) => {
      const text = landed > 0 ? `${message} Your other changes were saved.` : message;
      setError(text);
      toast.error(text);
    };
    try {
      // Add first so they never have zero roles.
      for (const roleId of toAdd) {
        const result = await assignRole(gymId, member.id, roleId);
        if (result.error) return fail(result.error);
        landed++;
        setSaved((prev) => new Set(prev).add(roleId));
      }
      for (const roleId of toRemove) {
        const result = await removeRole(gymId, member.id, roleId);
        if (result.error) return fail(result.error);
        landed++;
        setSaved((prev) => {
          const next = new Set(prev);
          next.delete(roleId);
          return next;
        });
      }
      toast.success('Roles updated.');
      onClose();
    } catch {
      fail('Could not update roles. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      dismissible={!pending}
      size="sm"
      title={`Edit roles for ${member.user.fullName}`}
      description="One person can hold more than one role."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={handleSave} status={pending ? 'loading' : 'idle'}>
            Save
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2">
        <legend className="sr-only">Roles</legend>
        {roles.map((r) => {
          const locked = r.name === StaffRole.OWNER && !canGrantOwner;
          const checked = selected.has(r.id);
          return (
            <label
              key={r.id}
              className={cn(
                'flex gap-3 rounded-md border px-3 py-2.5 transition focus-within:ring-2 focus-within:ring-focus-ring',
                checked ? 'border-primary bg-primary/10' : 'border-border',
                locked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-hover',
              )}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(r.id)}
                disabled={locked || pending}
                className="mt-1 accent-primary"
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">{roleLabel(r.name)}</span>
                <span className="block text-xs text-muted-foreground">
                  {locked ? 'Only an owner can change this role.' : ROLE_DESCRIPTION[r.name as StaffRole] ?? r.description}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </Dialog>
  );
}
