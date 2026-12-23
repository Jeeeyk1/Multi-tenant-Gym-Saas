'use server';

import { revalidatePath } from 'next/cache';
import { StaffRole } from '@gym-saas/contracts';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { actionGym } from '@/lib/session-gym';
import { PHONE_HINT, STAFF_NAME_MAX_LENGTH, STAFF_NAME_MIN_LENGTH, isPhone } from '@/lib/form-validation';

const STAFF_NOT_FOUND = 'Staff member not found.';
const INVITE_GONE = 'This invite was already accepted or cancelled.';

export async function inviteStaff(
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string; invited?: { email: string; emailSent: boolean } }> {
  const fullName = (formData.get('fullName') as string | null)?.trim() ?? '';
  const email = (formData.get('email') as string | null)?.trim().toLowerCase() ?? '';
  const phone = (formData.get('phone') as string | null)?.trim() || undefined;
  const roleValue = formData.get('role');
  const role = Object.values(StaffRole).find((r) => r === roleValue);

  if (!fullName || !email) return { error: 'Full name and email are required.' };
  if (fullName.length < STAFF_NAME_MIN_LENGTH || fullName.length > STAFF_NAME_MAX_LENGTH)
    return { error: `Name must be ${STAFF_NAME_MIN_LENGTH} to ${STAFF_NAME_MAX_LENGTH} characters.` };
  if (phone && !isPhone(phone)) return { error: `Check the phone number. ${PHONE_HINT}.` };
  if (!role) return { error: 'Choose a role.' };
  const t = await actionGym([]);
  if ('error' in t) return t;

  try {
    const result = await api.post<{ invitationId: string; emailSent: boolean }>(`/gyms/${t.gymId}/staff`, {
      fullName,
      email,
      phone,
      role,
    });
    revalidatePath('/dashboard/staff');
    return { invited: { email, emailSent: result.emailSent } };
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e.code === 'STAFF_ALREADY_EXISTS') return { error: 'This person is already on your team.' };
    if (e.code === 'STAFF_INVITE_PENDING') return { error: 'This person already has a pending invite. Resend it from the list.' };
    if (e.code === 'OWNER_ROLE_PROTECTED') return { error: 'Only an owner can invite another owner.' };
    return { error: formatApiError(err, 'Failed to invite staff.') };
  }
}

export async function deactivateStaff(staffId: string): Promise<{ error?: string }> {
  const t = await actionGym([staffId], STAFF_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.delete(`/gyms/${t.gymId}/staff/${encodeURIComponent(staffId)}`);
    revalidatePath('/dashboard/staff');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to deactivate staff.') };
  }
}

export async function resendStaffInvite(
  staffId: string,
): Promise<{ error?: string; email?: string; emailSent?: boolean }> {
  const t = await actionGym([staffId], STAFF_NOT_FOUND);
  if ('error' in t) return t;
  try {
    const result = await api.post<{ email: string; emailSent: boolean }>(
      `/gyms/${t.gymId}/staff/${encodeURIComponent(staffId)}/resend-invite`,
      {},
    );
    return { email: result.email, emailSent: result.emailSent };
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e.code === 'ALREADY_ACTIVATED') return { error: 'This person has already activated their account.' };
    if (e.code === 'STAFF_INACTIVE') return { error: 'Reactivate this staff member before resending the invite.' };
    return { error: formatApiError(err, 'Failed to resend the invite.') };
  }
}

export async function resendStaffInvitation(
  invitationId: string,
): Promise<{ error?: string; email?: string; emailSent?: boolean }> {
  const t = await actionGym([invitationId], INVITE_GONE);
  if ('error' in t) return t;
  try {
    const result = await api.post<{ email: string; emailSent: boolean }>(
      `/gyms/${t.gymId}/staff/invitations/${encodeURIComponent(invitationId)}/resend`,
      {},
    );
    revalidatePath('/dashboard/staff');
    return { email: result.email, emailSent: result.emailSent };
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e.code === 'STAFF_INVITE_NOT_FOUND') return { error: 'This invite was already accepted or cancelled.' };
    if (e.code === 'OWNER_ROLE_PROTECTED') return { error: 'Only an owner can manage an owner invite.' };
    return { error: formatApiError(err, 'Failed to resend the invite.') };
  }
}

export async function cancelStaffInvitation(invitationId: string): Promise<{ error?: string }> {
  const t = await actionGym([invitationId], INVITE_GONE);
  if ('error' in t) return t;
  try {
    await api.delete(`/gyms/${t.gymId}/staff/invitations/${encodeURIComponent(invitationId)}`);
    revalidatePath('/dashboard/staff');
    return {};
  } catch (err: unknown) {
    const e = err as { code?: string };
    if (e.code === 'STAFF_INVITE_NOT_FOUND') return { error: 'This invite was already accepted or cancelled.' };
    if (e.code === 'OWNER_ROLE_PROTECTED') return { error: 'Only an owner can manage an owner invite.' };
    return { error: formatApiError(err, 'Failed to cancel the invite.') };
  }
}

export async function assignRole(staffId: string, roleId: string): Promise<{ error?: string }> {
  const t = await actionGym([staffId, roleId], STAFF_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.post(`/gyms/${t.gymId}/staff/${encodeURIComponent(staffId)}/roles`, { roleId });
    revalidatePath('/dashboard/staff');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to assign role.') };
  }
}

export async function removeRole(staffId: string, roleId: string): Promise<{ error?: string }> {
  const t = await actionGym([staffId, roleId], STAFF_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.delete(`/gyms/${t.gymId}/staff/${encodeURIComponent(staffId)}/roles/${encodeURIComponent(roleId)}`);
    revalidatePath('/dashboard/staff');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to remove role.') };
  }
}
