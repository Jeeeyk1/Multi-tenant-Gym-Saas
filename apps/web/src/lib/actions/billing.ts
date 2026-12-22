'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { SESSION_ENDED, actionGym } from '@/lib/session-gym';
import type { MySubscriptionResponse } from '@/types/api';

export async function getMySubscription(): Promise<MySubscriptionResponse> {
  const t = await actionGym([]);
  if ('error' in t) throw new Error(SESSION_ENDED);
  return api.get<MySubscriptionResponse>(`/gyms/${t.gymId}/subscription`);
}

export async function submitPayment(
  invoiceId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string; success?: boolean }> {
  const reference = (formData.get('reference') as string | null)?.trim() ?? '';
  const method = (formData.get('method') as string | null)?.trim() || undefined;

  if (!reference) return { error: 'Payment reference is required.' };
  const t = await actionGym([invoiceId], 'Invoice not found.');
  if ('error' in t) return t;

  try {
    await api.post(`/gyms/${t.gymId}/subscription/invoices/${encodeURIComponent(invoiceId)}/pay`, { reference, method });
    revalidatePath('/dashboard/billing');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to submit payment.') };
  }
}
