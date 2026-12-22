'use client';

import { useState } from 'react';
import { addOutline, banOutline, closeCircleOutline, createOutline, mailOutline } from 'ionicons/icons';
import { Button, Dialog, Icon, PageHeader, RowActionsMenu, StatusPill, type RowAction } from '@gym-saas/ui';
import { cn } from '@/lib/utils';
import {
  PHONE_HINT,
  PHONE_MAX_LENGTH,
  PHONE_PATTERN,
  STAFF_NAME_MAX_LENGTH,
  STAFF_NAME_MIN_LENGTH,
} from '@/lib/form-validation';
import {
  inviteStaff,
  deactivateStaff,
  resendStaffInvite,
  resendStaffInvitation,
  cancelStaffInvitation,
} from '@/lib/actions/staff';
import { StaffRole } from '@gym-saas/contracts';
import { ROLE_DESCRIPTION, ROLE_LABEL, roleLabel } from '@/lib/roles';
import { useToast } from '@/components/ui/toast-provider';
import { EditRolesDialog } from './edit-roles-dialog';
import type { StaffMember, StaffInvitation, GymRole } from '@/types/api';

// Header and rows share one template so the columns line up.
const COLUMNS = 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_2rem]';

interface Props {
  gymId: string;
  staff: StaffMember[];
  /** People invited who haven't accepted yet. */
  invitations: StaffInvitation[];
  roles: GymRole[];
  /** Only owners can make someone an owner, or act on an owner. */
  canGrantOwner: boolean;
  /** The signed-in user. Nobody can change their own access. */
  currentUserId: string;
}

export function StaffClient({ gymId, staff, invitations, roles, canGrantOwner, currentUserId }: Props) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);

  return (
    <>
      <PageHeader
        title="Staff"
        description={
          <>
            <p>Invite your team and choose what each person does. One person can hold more than one role.</p>
            <p>
              {staff.filter((s) => s.isActive).length} active · {staff.filter((s) => !s.isActive).length} inactive
              {invitations.length > 0 && <> · {invitations.length} invited</>}
            </p>
          </>
        }
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <Icon icon={addOutline} size={18} />
            Invite staff
          </Button>
        }
      />

      {staff.length === 0 && invitations.length === 0 ? (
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
            {invitations.map((i) => (
              <InvitationRow
                key={i.id}
                gymId={gymId}
                invitation={i}
                canManage={canGrantOwner || i.role !== StaffRole.OWNER}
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

  async function handleResendInvite() {
    try {
      const result = await resendStaffInvite(gymId, member.id);
      if (result.error) toast.error(result.error);
      else if (result.emailSent) toast.success(`Invite email sent to ${result.email}.`);
      else toast.error(`The invite email to ${result.email} could not be sent. Try again later.`);
    } catch {
      toast.error('Could not resend the invite. Check your connection and try again.');
    }
  }

  const invitePending = member.isActive && member.activationPending;

  const actions: RowAction[] = canManage
    ? [
        ...(onEditRoles ? [{ id: 'edit-roles', label: 'Edit roles', icon: createOutline, onSelect: onEditRoles }] : []),
        ...(invitePending
          ? [{ id: 'resend-invite', label: 'Resend invite', icon: mailOutline, onSelect: handleResendInvite }]
          : []),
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
        {invitePending && <StatusPill tone="warning">Invite pending</StatusPill>}
      </div>
      <p className="text-sm text-muted-foreground truncate">{member.user.email}</p>
      <div className="flex flex-wrap gap-1.5">
        {member.roles.map((r) => (
          <span key={r.id} className="text-xs font-semibold px-2 py-0.5 rounded-pill border border-border text-foreground">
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

/** Someone invited who hasn't accepted yet: only what was typed in the invite, no access to the gym. */
function InvitationRow({
  gymId,
  invitation,
  canManage,
}: {
  gymId: string;
  invitation: StaffInvitation;
  /** Mirrors the API: owner invites only by an owner. */
  canManage: boolean;
}) {
  const toast = useToast();

  async function handleResend() {
    try {
      const result = await resendStaffInvitation(gymId, invitation.id);
      if (result.error) toast.error(result.error);
      else if (result.emailSent) toast.success(`Invite email sent to ${result.email}.`);
      else toast.error(`The invite email to ${result.email} could not be sent. Try again later.`);
    } catch {
      toast.error('Could not resend the invite. Check your connection and try again.');
    }
  }

  async function handleCancel() {
    try {
      const result = await cancelStaffInvitation(gymId, invitation.id);
      if (result.error) toast.error(result.error);
      else toast.success(`Invite for ${invitation.email} cancelled.`);
    } catch {
      toast.error('Could not cancel the invite. Check your connection and try again.');
    }
  }

  const actions: RowAction[] = canManage
    ? [
        { id: 'resend-invite', label: 'Resend invite', icon: mailOutline, onSelect: handleResend },
        {
          id: 'cancel-invite',
          label: 'Cancel invite',
          icon: closeCircleOutline,
          destructive: true,
          confirm: {
            title: `Cancel the invite for ${invitation.fullName}?`,
            message: 'The link in their email stops working. You can invite them again later.',
            confirmLabel: 'Cancel invite',
            variant: 'destructive',
          },
          onSelect: handleCancel,
        },
      ]
    : [];

  return (
    <li className={cn('grid grid-cols-1 gap-2 md:gap-4 items-center px-5 py-3 hover:bg-hover transition-colors', COLUMNS)}>
      <div className="flex items-center gap-2 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{invitation.fullName}</p>
        {invitation.expired ? (
          <StatusPill tone="neutral">Invite expired</StatusPill>
        ) : (
          <StatusPill tone="warning">Invite pending</StatusPill>
        )}
      </div>
      <p className="text-sm text-muted-foreground truncate">{invitation.email}</p>
      <div className="flex flex-wrap gap-1.5">
        {invitation.role && (
          <span className="text-xs font-semibold px-2 py-0.5 rounded-pill border border-dashed border-border text-muted-foreground">
            {roleLabel(invitation.role)}
          </span>
        )}
      </div>
      <div className="flex md:justify-end">
        <RowActionsMenu label={`Actions for ${invitation.fullName}`} actions={actions} />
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
      } else if (result.invited) {
        const { email, emailSent } = result.invited;
        if (!emailSent) toast.warning(`Invite saved, but the email to ${email} could not be sent. Resend it from the list.`);
        else toast.success(`Invite email sent to ${email}. They join your team when they accept.`);
        onClose();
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
    <Dialog open onClose={onClose} title="Invite to your team" size="sm" dismissible={!isPending}>
      <form method="post" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="invite-full-name" className="block text-xs font-medium text-muted-foreground mb-1.5">
            Full name <span className="text-destructive">*</span>
          </label>
          <input id="invite-full-name" name="fullName" type="text" required placeholder="Jane Doe" disabled={isPending}
            minLength={STAFF_NAME_MIN_LENGTH} maxLength={STAFF_NAME_MAX_LENGTH}
            className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition" />
        </div>
        <div>
          <label htmlFor="invite-email" className="block text-xs font-medium text-muted-foreground mb-1.5">
            Email <span className="text-destructive">*</span>
          </label>
          <input id="invite-email" name="email" type="email" required placeholder="jane@example.com" disabled={isPending}
            className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition" />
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
          <label htmlFor="invite-phone" className="block text-xs font-medium text-muted-foreground mb-1.5">
            Phone <span className="text-muted-foreground font-normal normal-case">(optional)</span>
          </label>
          <input id="invite-phone" name="phone" type="tel" placeholder="+63 912 345 6789" disabled={isPending}
            pattern={PHONE_PATTERN} maxLength={PHONE_MAX_LENGTH} title={PHONE_HINT}
            className="w-full bg-surface py-2.5 border border-border rounded-md px-3 text-foreground placeholder:text-placeholder focus:outline-none focus:ring-1 focus:ring-focus-ring focus:border-focus-ring transition" />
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
            Send invite
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
