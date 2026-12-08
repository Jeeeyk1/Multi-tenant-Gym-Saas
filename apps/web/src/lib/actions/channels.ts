'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import type { ChannelSummary } from '@/types/api';

export interface ChannelInput {
  name: string;
  description: string | null;
  requiresApproval: boolean;
}

export async function createChannel(gymId: string, input: ChannelInput): Promise<{ error?: string; channel?: ChannelSummary }> {
  try {
    const channel = await api.post<ChannelSummary>(`/gyms/${gymId}/channels`, {
      name: input.name,
      ...(input.description ? { description: input.description } : {}),
      requiresApproval: input.requiresApproval,
    });
    revalidatePath('/dashboard/chat');
    return { channel };
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not create the channel.') };
  }
}

/** General can't need approval, so its edit never sends `requiresApproval`. */
export async function updateChannel(
  gymId: string,
  channelId: string,
  input: { name: string; description: string | null; requiresApproval?: boolean },
): Promise<{ error?: string }> {
  try {
    await api.patch<ChannelSummary>(`/gyms/${gymId}/channels/${channelId}`, input);
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not save the channel.') };
  }
}

export async function archiveChannel(gymId: string, channelId: string): Promise<{ error?: string }> {
  try {
    await api.post<ChannelSummary>(`/gyms/${gymId}/channels/${channelId}/archive`);
    revalidatePath('/dashboard/chat');
    revalidatePath('/dashboard/chat/requests');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not archive the channel.') };
  }
}

export async function restoreChannel(gymId: string, channelId: string): Promise<{ error?: string }> {
  try {
    await api.post<ChannelSummary>(`/gyms/${gymId}/channels/${channelId}/restore`);
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not restore the channel.') };
  }
}

export async function approveJoinRequest(gymId: string, requestId: string): Promise<{ error?: string }> {
  try {
    await api.post(`/gyms/${gymId}/channels/join-requests/${requestId}/approve`);
    revalidatePath('/dashboard/chat/requests');
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not approve the request.') };
  }
}

export async function declineJoinRequest(gymId: string, requestId: string): Promise<{ error?: string }> {
  try {
    await api.post(`/gyms/${gymId}/channels/join-requests/${requestId}/decline`);
    revalidatePath('/dashboard/chat/requests');
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not decline the request.') };
  }
}
