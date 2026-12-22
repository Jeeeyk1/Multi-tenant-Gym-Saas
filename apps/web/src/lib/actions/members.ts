'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import {
  EMAIL_MAX_LENGTH,
  MAX_RENEWAL_AMOUNT,
  MEMBER_NAME_MAX_LENGTH,
  PHONE_HINT,
  isPhone,
  tooLongMessage,
} from '@/lib/form-validation';
import type { RenewalRecord } from '@/types/api';

export async function registerMember(
  gymId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string; memberId?: string; emailSent?: boolean }> {
  const fullName = (formData.get('fullName') as string | null)?.trim() ?? '';
  const email = (formData.get('email') as string | null)?.trim().toLowerCase() ?? '';
  const phone = (formData.get('phone') as string | null)?.trim() || undefined;
  const planId = (formData.get('planId') as string | null) || undefined;
  const expiryDate = (formData.get('expiryDate') as string | null) || undefined;

  if (!fullName || !email) return { error: 'Full name and email are required.' };
  if (fullName.length > MEMBER_NAME_MAX_LENGTH) return { error: tooLongMessage('Full name', MEMBER_NAME_MAX_LENGTH) };
  if (email.length > EMAIL_MAX_LENGTH) return { error: tooLongMessage('Email', EMAIL_MAX_LENGTH) };
  if (!planId && !expiryDate) return { error: 'Select a plan or enter an expiry date.' };
  if (phone && !isPhone(phone)) return { error: `Check the phone number. ${PHONE_HINT}.` };

  let member: { memberId: string; emailSent: boolean };
  try {
    member = await api.post<{ memberId: string; emailSent: boolean }>(`/gyms/${gymId}/members`, {
      fullName,
      email,
      phone,
      planId,
      expiryDate,
    });
  } catch (err: unknown) {
    const e = err as { code?: string; message?: string };
    if (e.code === 'CONFLICT' || e.message?.toLowerCase().includes('already'))
      return { error: 'A member with this email already exists.' };
    return { error: formatApiError(err, 'Registration failed. Please try again.') };
  }

  revalidatePath('/dashboard/members');
  return { memberId: member.memberId, emailSent: member.emailSent };
}

export async function suspendMember(gymId: string, memberId: string): Promise<{ error?: string }> {
  try {
    await api.patch(`/gyms/${gymId}/members/${memberId}/suspend`);
    revalidatePath(`/dashboard/members/${memberId}`);
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not suspend member.') };
  }
}

export async function reactivateMember(gymId: string, memberId: string): Promise<{ error?: string }> {
  try {
    await api.patch(`/gyms/${gymId}/members/${memberId}/reactivate`);
    revalidatePath(`/dashboard/members/${memberId}`);
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not reactivate member.') };
  }
}

export async function renewMember(
  gymId: string,
  memberId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const amountPaid = parseFloat((formData.get('amountPaid') as string | null) ?? '0');
  const planId = (formData.get('planId') as string | null) || undefined;
  const paymentMethod = (formData.get('paymentMethod') as string | null)?.trim() || undefined;
  const notes = (formData.get('notes') as string | null)?.trim() || undefined;

  if (!amountPaid || amountPaid <= 0) return { error: 'Enter a valid amount paid.' };
  if (amountPaid > MAX_RENEWAL_AMOUNT)
    return { error: `Amount can't be more than ₱${MAX_RENEWAL_AMOUNT.toLocaleString('en-PH')}.` };

  try {
    await api.post<RenewalRecord>(`/gyms/${gymId}/members/${memberId}/renew`, {
      amountPaid,
      planId,
      paymentMethod,
      notes,
    });
    revalidatePath(`/dashboard/members/${memberId}`);
    return {};
  } catch (err: unknown) {
    if ((err as { code?: string }).code === 'MISSING_PLAN_ID')
      return { error: "Choose a plan: this member doesn't have one yet." };
    return { error: formatApiError(err, 'Renewal failed. Please try again.') };
  }
}

export async function removeMember(gymId: string, memberId: string): Promise<{ error?: string }> {
  try {
    await api.delete(`/gyms/${gymId}/members/${memberId}`);
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not remove member.') };
  }
  revalidatePath('/dashboard/members');
  return {};
}
