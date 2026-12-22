'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { actionGym } from '@/lib/session-gym';
import type { ChatMessage } from '@/types/api';

const MESSAGE_NOT_FOUND = 'Message not found.';

export async function sendMessage(
  conversationId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const content = (formData.get('content') as string | null)?.trim() ?? '';
  if (!content) return { error: 'Message cannot be empty.' };
  const t = await actionGym([conversationId], 'Conversation not found.');
  if ('error' in t) return t;

  try {
    await api.post<ChatMessage>(
      `/gyms/${t.gymId}/conversations/${encodeURIComponent(conversationId)}/messages`,
      { content },
    );
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    const e = err as { message?: string };
    return { error: e.message ?? 'Failed to send message.' };
  }
}

export async function deleteMessage(conversationId: string, messageId: string): Promise<{ error?: string }> {
  const t = await actionGym([conversationId, messageId], MESSAGE_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.delete(
      `/gyms/${t.gymId}/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
    );
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to delete message.') };
  }
}

/** Keeps the message and closes its open reports. */
export async function dismissReport(messageId: string): Promise<{ error?: string }> {
  const t = await actionGym([messageId], MESSAGE_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.post(`/gyms/${t.gymId}/chat/reports/${encodeURIComponent(messageId)}/dismiss`);
    revalidatePath('/dashboard/chat/reports');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not dismiss the report.') };
  }
}

/** Removes the message for everyone and closes its open reports. */
export async function removeReportedMessage(messageId: string): Promise<{ error?: string }> {
  const t = await actionGym([messageId], MESSAGE_NOT_FOUND);
  if ('error' in t) return t;
  try {
    await api.post(`/gyms/${t.gymId}/chat/reports/${encodeURIComponent(messageId)}/remove`);
    revalidatePath('/dashboard/chat/reports');
    revalidatePath('/dashboard/chat');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Could not remove the message.') };
  }
}
