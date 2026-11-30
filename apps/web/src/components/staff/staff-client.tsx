'use client';

import { useState } from 'react';
import { banOutline, createOutline } from 'ionicons/icons';
import { RowActionsMenu, StatusPill, type RowAction } from '@gym-saas/ui';
import { cn } from '@/lib/utils';
import { inviteStaff, deactivateStaff } from '@/lib/actions/staff';
import { StaffRole } from '@gym-saas/contracts';
import { ROLE_DESCRIPTION, ROLE_LABEL, roleLabel } from '@/lib/roles';
import { useToast } from '@/components/ui/toast-provider';
import { EditRolesDialog } from './edit-roles-dialog';
import type { StaffMember, GymRole } from '@/types/api';

const ROLE_COLORS: Record<string, string> = {
  OWNER: 'text-primary border-primary/40 bg-primary/10',
  STAFF: 'text-success border-success/40 bg-success-bg',
  TRAINER: 'text-warning border-warning/40 bg-warning-bg',
};

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2rem]';

interface Props {
  gymId: string;
  staff: StaffMember[];
  roles: GymRole[];
  /** Only owners can make someone an owner, or act on an owner. */
  canGrantOwner: boolean;
  /** The signed-in user. Nobody can change their own access. */
  currentUserId: string;
}

export function StaffClient({ gymId, staff, roles, canGrantOwner, currentUserId }: Props) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);

  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {staff.filter((s) => s.isActive).length} active · {staff.filter((s) => !s.isActive).length} inactive
        </p>
        <button
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground text-sm py-2 font-semibold px-4 rounded-md hover:bg-primary-hover transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <span className="text-base leading-none">+</span>
          Invite staff
        </button>
      </div>

      {staff.length === 0 ? (
        <div className="bg-surface border border-border rounded-xl p-12 text-center">
          <p className="text-sm text-muted-foreground">No staff members yet. Invite someone to get started.</p>
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-xl overflow-hidden">
          <div className={cn('hidden md:grid gap-4 px-5 py-3 border-b border-border', COLUMNS)}>
            {['Staff', 'Email', 'Roles', ''].map((h) => (
              <p key={h} className="text-xs font-semibold text-muted-foreground">
                {h}
              </p>
            ))}
          </div>
          <ul className="divide-y divide-border">
            {staff.map((s) => (
              <StaffRow
                key={s.id}
                gymId={gymId}
                member={s}
                canManage={s.isActive && s.user.id !== currentUserId && (canGrantOwner || !isOwner(s))}
                // Empty when roles failed to load.
                onEditRoles={roles.length > 0 ? () => setEditing(s) : undefined}
              />
            ))}
          </ul>
        </div>
      )}

      {inviteOpen && (
        <InviteModal gymId={gymId} canGrantOwner={canGrantOwner} onClose={() => setInviteOpen(false)} />
      )}
      {editing && (
        <EditRolesDialog
          gymId={gymId}
          member={editing}
          roles={roles}
          canGrantOwner={canGrantOwner}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function isOwner(member: StaffMember): boolean {
  return member.roles.some((r) => r.role.name === StaffRole.OWNER);
}

function StaffRow({
  gymId,
  member,
  canManage,
  onEditRoles,
}: {
  gymId: string;
  member: StaffMember;
  /** Mirrors the API: active, not yourself, owners only by an owner. */
  canManage: boolean;
  onEditRoles?: () => void;
}) {
  const toast = useToast();

  async function handleDeactivate() {
    try {
      const result = await deactivateStaff(gymId, member.id);
      if (result.error) toast.error(result.error);
      else toast.success(`${member.user.fullName} deactivated.`);
    } catch {
      toast.error('Could not deactivate. Check your connection and try again.');
    }
  }

  const actions: RowAction[] = canManage
    ? [
        ...(onEditRoles ? [{ id: 'edit-roles', label: 'Edit roles', icon: createOutline, onSelect: onEditRoles }] : []),
        {
          id: 'deactivate',
          label: 'Deactivate',
          icon: banOutline,
          destructive: true,
          confirm: {
            title: `Deactivate ${member.user.fullName}?`,
            message: 'They lose access to the gym the next time their sign-in refreshes.',
            confirmLabel: 'Deactivate',
            variant: 'destructive',
          },
          onSelect: handleDeactivate,
        },
      ]
    : [];

  return (
    <li className={cn('grid grid-cols-1 gap-2 md:gap-4 items-center px-5 py-3 hover:bg-hover transition-colors', COLUMNS)}>
      <div className="flex items-center gap-2 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{member.user.fullName}</p>
        {!member.isActive && <StatusPill tone="neutral">Inactive</StatusPill>}
      </div>
      <p className="text-sm text-muted-foreground truncate">{member.user.email}</p>
      <div className="flex flex-wrap gap-1.5">
        {member.roles.map((r) => (
          <span
            key={r.id}
            className={cn(
              'text-xs font-semibold px-2 py-0.5 rounded-pill border',
              ROLE_COLORS[r.role.name] ?? 'text-muted-foreground border-border',
            )}
          >
            {roleLabel(r.role.name)}
          </span>
        ))}
      </div>
      <div className="flex md:justify-end">
        <RowActionsMenu label={`Actions for ${member.user.fullName}`} actions={actions} />
      </div>
    </li>
  );
}

const INVITE_ROLES = [StaffRole.STAFF, StaffRole.TRAINER, StaffRole.OWNER];

function InviteModal({ gymId, canGrantOwner, onClose }: { gymId: string; canGrantOwner: boolean; onClose: () => void }) {
  const toast = useToast();
  const [role, setRole] = useState<StaffRole>(StaffRole.STAFF);
  const roleChoices = INVITE_ROLES.filter((r) => r !== StaffRole.OWNER || canGrantOwner);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const fd = new FormData(e.currentTarget);
      const result = await inviteStaff(gymId, {}, fd);
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else if (result.inviteToken) {
        toast.success('Invitation created.');
        setInviteToken(result.inviteToken);
      }
    } catch {
      const message = 'Could not send invite. Check your connection and try again.';
      setError(message);
      toast.error(message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-scrim/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-surface border border-border rounded-xl shadow-1 p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-foreground">Invite to your team</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition text-lg px-1">✕</button>
        </div>

        {inviteToken ? (
          <div className="space-y-4">
            <p className="text-sm text-success font-medium">✓ Invitation created successfully!</p>
            <div>
              <p className="text-xs text-muted-foreground mb-1.5 font-medium">Activation token</p>
              <p className="text-xs font-mono bg-background border border-border rounded-lg px-3 py-2 break-all text-foreground">
                {inviteToken}
              </p>
              <p className="text-xs text-muted-foreground mt-1.5">
                Share this token with the staff member to activate their account.
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full bg-primary text-primary-foreground font-semibold py-2.5 rounded-md hover:bg-primary-hover transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Full name <span className="text-destructive">*</span>
              </label>
              <input name="fullName" type="text" required placeholder="Jane Doe" disabled={isPending}
                className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Email <span className="text-destructive">*</span>
              </label>
              <input name="email" type="email" required placeholder="jane@example.com" disabled={isPending}
                className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition" />
            </div>
            <fieldset>
              <legend className="block text-xs font-medium text-muted-foreground mb-1.5">
                Role <span className="text-destructive">*</span>
              </legend>
              <div className="space-y-2">
                {roleChoices.map((r) => (
                  <label
                    key={r}
                    className={cn(
                      'flex gap-3 rounded-md border px-3 py-2.5 cursor-pointer transition focus-within:ring-2 focus-within:ring-focus-ring',
                      role === r ? 'border-primary bg-primary/10' : 'border-border hover:bg-hover',
                    )}
                  >
                    <input
                      type="radio"
                      name="role"
                      value={r}
                      checked={role === r}
                      onChange={() => setRole(r)}
                      disabled={isPending}
                      className="mt-1 accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-foreground">{ROLE_LABEL[r]}</span>
                      <span className="block text-xs text-muted-foreground">{ROLE_DESCRIPTION[r]}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                Phone <span className="text-muted-foreground font-normal normal-case">(optional)</span>
              </label>
              <input name="phone" type="tel" placeholder="+63 912 345 6789" disabled={isPending}
                className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition" />
            </div>
            {error && (
              <div className="bg-destructive-bg border border-destructive rounded-md px-3 py-2">
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={onClose} disabled={isPending}
                className="bg-surface flex-1 px-4 py-2.5 text-sm rounded-md border border-border text-foreground hover:text-foreground transition disabled:opacity-50 font-semibold hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                Cancel
              </button>
              <button type="submit" disabled={isPending}
                className="flex-1 bg-primary text-primary-foreground font-semibold py-2.5 rounded-md hover:bg-primary-hover transition disabled:bg-disabled disabled:text-disabled-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                {isPending ? 'Inviting…' : 'Send invite'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
