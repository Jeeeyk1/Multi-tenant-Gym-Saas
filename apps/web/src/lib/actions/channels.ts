'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { actionGym } from '@/lib/session-gym';
import type { ChannelSummary } from '@/types/api';

const CHANNEL_NOT_FOUND = 'Channel not found.';
const REQUEST_NOT_FOUND = 'This request is no longer pending.';

export interface ChannelInput {
  name: string;
  description: string | null;
  requiresApproval: boolean;
}

export async function createChannel(input: ChannelInput): Promise<{ error?: string; channel?: ChannelSummary }> {
  const t = await actionGym([]);
  if ('error' in t) return t;
  try {
    const channel = await api.post<ChannelSummary>(`/gyms/${t.gymId}/channels`, {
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
  channelId: string,
  input: { name: string; description: string | null; requiresApproval?: boolean },
): Promise<{ error?: string }> {
  const t = await actionGym([channelId], CHANNEL_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.patch<ChannelSummary>(`/gyms/${t.gymId}/channels/${encodeURIComponent(channelId)}`, input);
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not save the channel.') };
  }
}

export async function archiveChannel(channelId: string): Promise<{ error?: string }> {
  const t = await actionGym([channelId], CHANNEL_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.post<ChannelSummary>(`/gyms/${t.gymId}/channels/${encodeURIComponent(channelId)}/archive`);
    revalidatePath('/dashboard/chat');
    revalidatePath('/dashboard/chat/requests');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not archive the channel.') };
  }
}

export async function restoreChannel(channelId: string): Promise<{ error?: string }> {
  const t = await actionGym([channelId], CHANNEL_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.post<ChannelSummary>(`/gyms/${t.gymId}/channels/${encodeURIComponent(channelId)}/restore`);
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not restore the channel.') };
  }
}

export async function approveJoinRequest(requestId: string): Promise<{ error?: string }> {
  const t = await actionGym([requestId], REQUEST_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.post(`/gyms/${t.gymId}/channels/join-requests/${encodeURIComponent(requestId)}/approve`);
    revalidatePath('/dashboard/chat/requests');
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not approve the request.') };
  }
}

export async function declineJoinRequest(requestId: string): Promise<{ error?: string }> {
  const t = await actionGym([requestId], REQUEST_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.post(`/gyms/${t.gymId}/channels/join-requests/${encodeURIComponent(requestId)}/decline`);
    revalidatePath('/dashboard/chat/requests');
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not decline the request.') };
  }
}
