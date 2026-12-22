'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import {
  ANNOUNCEMENT_CONTENT_MAX_LENGTH,
  ANNOUNCEMENT_TITLE_MAX_LENGTH,
  tooLongMessage,
} from '@/lib/form-validation';
import type { StaffAnnouncement } from '@/types/api';

function announcementLimitError(title: string | undefined, content: string | undefined): string | null {
  if (title && title.length > ANNOUNCEMENT_TITLE_MAX_LENGTH) return tooLongMessage('Title', ANNOUNCEMENT_TITLE_MAX_LENGTH);
  if (content && content.length > ANNOUNCEMENT_CONTENT_MAX_LENGTH)
    return tooLongMessage('Content', ANNOUNCEMENT_CONTENT_MAX_LENGTH);
  return null;
}

export async function createAnnouncement(
  gymId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const title = (formData.get('title') as string | null)?.trim() ?? '';
  const content = (formData.get('content') as string | null)?.trim() ?? '';
  const isPinned = formData.get('isPinned') === 'true';
  const publishAt = (formData.get('publishAt') as string | null) || undefined;
  const expiresAt = (formData.get('expiresAt') as string | null) || undefined;

  if (!title || !content) return { error: 'Title and content are required.' };
  const limitError = announcementLimitError(title, content);
  if (limitError) return { error: limitError };

  try {
    await api.post<StaffAnnouncement>(`/gyms/${gymId}/announcements`, {
      title,
      content,
      isPinned,
      publishAt: publishAt ? new Date(publishAt).toISOString() : undefined,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
    });
    revalidatePath('/dashboard/announcements');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to create announcement.') };
  }
}

export async function updateAnnouncement(
  gymId: string,
  announcementId: string,
  _prev: { error?: string },
  formData: FormData,
): Promise<{ error?: string }> {
  const title = (formData.get('title') as string | null)?.trim() || undefined;
  const content = (formData.get('content') as string | null)?.trim() || undefined;
  const isPinned = formData.get('isPinned') === 'true';
  const publishAtRaw = formData.get('publishAt') as string | null;
  const expiresAtRaw = formData.get('expiresAt') as string | null;

  const limitError = announcementLimitError(title, content);
  if (limitError) return { error: limitError };

  const body: Record<string, unknown> = { title, content, isPinned };
  if (publishAtRaw !== null) {
    body.publishAt = publishAtRaw ? new Date(publishAtRaw).toISOString() : null;
  }
  if (expiresAtRaw !== null) {
    body.expiresAt = expiresAtRaw ? new Date(expiresAtRaw).toISOString() : null;
  }

  try {
    await api.patch<StaffAnnouncement>(`/gyms/${gymId}/announcements/${announcementId}`, body);
    revalidatePath('/dashboard/announcements');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to update announcement.') };
  }
}

export async function archiveAnnouncement(
  gymId: string,
  announcementId: string,
): Promise<{ error?: string }> {
  try {
    await api.delete(`/gyms/${gymId}/announcements/${announcementId}`);
    revalidatePath('/dashboard/announcements');
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to archive announcement.') };
  }
}
