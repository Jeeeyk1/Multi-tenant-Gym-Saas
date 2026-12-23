'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { actionGym } from '@/lib/session-gym';
import {
  MAX_PLAN_DURATION_DAYS,
  MAX_PLAN_PRICE,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_NAME_MAX_LENGTH,
  tooLongMessage,
} from '@/lib/form-validation';
import type { MembershipPlan } from '@/types/api';

const PLAN_NOT_FOUND = 'Plan not found.';

/** The plan DTOs' limits, checked here so the form gets a plain message instead of the API's field text. */
function planLimitError(plan: { name?: string; description?: string; price?: number; durationDays?: number }): string | null {
  if (plan.name && plan.name.length > PLAN_NAME_MAX_LENGTH) return tooLongMessage('Plan name', PLAN_NAME_MAX_LENGTH);
  if (plan.description && plan.description.length > PLAN_DESCRIPTION_MAX_LENGTH)
    return tooLongMessage('Description', PLAN_DESCRIPTION_MAX_LENGTH);
  if (plan.price !== undefined && plan.price > MAX_PLAN_PRICE)
    return `Price can't be more than ₱${MAX_PLAN_PRICE.toLocaleString('en-PH')}.`;
  if (plan.durationDays !== undefined && plan.durationDays > MAX_PLAN_DURATION_DAYS)
    return `Duration can't be more than ${MAX_PLAN_DURATION_DAYS.toLocaleString('en-US')} days.`;
  return null;
}

export async function createPlan(
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const name = (formData.get('name') as string | null)?.trim() ?? '';
  const type = (formData.get('type') as string | null) ?? '';
  const description = (formData.get('description') as string | null)?.trim() || undefined;
  const price = parseFloat((formData.get('price') as string | null) ?? '0');
  const durationDays = parseInt((formData.get('durationDays') as string | null) ?? '0', 10);

  if (!name || !type) return { error: 'Name and type are required.' };
  if (!price || price <= 0) return { error: 'Price must be greater than 0.' };
  if (!durationDays || durationDays < 1) return { error: 'Duration must be at least 1 day.' };
  const limitError = planLimitError({ name, description, price, durationDays });
  if (limitError) return { error: limitError };
  const t = await actionGym([]);
  if ('error' in t) return t;

  try {
    await api.post<MembershipPlan>(`/gyms/${t.gymId}/plans`, {
      name,
      type,
      description,
      price,
      durationDays,
    });
    revalidatePath('/dashboard/plans');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to create plan.') };
  }
}

export async function updatePlan(
  planId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const name = (formData.get('name') as string | null)?.trim() || undefined;
  const type = (formData.get('type') as string | null) || undefined;
  const description = (formData.get('description') as string | null)?.trim() || undefined;
  const priceRaw = formData.get('price') as string | null;
  const durationRaw = formData.get('durationDays') as string | null;
  const price = priceRaw ? parseFloat(priceRaw) : undefined;
  const durationDays = durationRaw ? parseInt(durationRaw, 10) : undefined;

  if (price !== undefined && !(price > 0)) return { error: 'Price must be greater than 0.' };
  if (durationDays !== undefined && !(durationDays >= 1)) return { error: 'Duration must be at least 1 day.' };
  const limitError = planLimitError({ name, description, price, durationDays });
  if (limitError) return { error: limitError };
  const t = await actionGym([planId], PLAN_NOT_FOUND);
  if ('error' in t) return t;

  try {
    await api.patch<MembershipPlan>(`/gyms/${t.gymId}/plans/${encodeURIComponent(planId)}`, {
      name,
      type,
      description,
      price,
      durationDays,
    });
    revalidatePath('/dashboard/plans');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to update plan.') };
  }
}

export async function togglePlanActive(planId: string, isActive: boolean): Promise<{ error?: string }> {
  if (typeof isActive !== 'boolean') return { error: 'Invalid value.' };
  const t = await actionGym([planId], PLAN_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.patch(`/gyms/${t.gymId}/plans/${encodeURIComponent(planId)}`, { isActive });
    revalidatePath('/dashboard/plans');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to update plan.') };
  }
}
