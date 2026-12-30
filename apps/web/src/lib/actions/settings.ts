'use server';

import { cookies } from 'next/headers';
import { SERVER_API_URL, proxyHeaders } from '@/lib/internal-api';
import { api } from '@/lib/api';
import { getSessionUser } from '@/lib/auth';
import { SESSION_ENDED, sessionGymId } from '@/lib/session-gym';
import { formatApiError } from '@/lib/format-error';
import {
  EMAIL_MAX_LENGTH,
  GYM_DESCRIPTION_MAX_LENGTH,
  PHONE_HINT,
  PHONE_MAX_LENGTH,
  PROFILE_URL_MAX_LENGTH,
  isPhone,
  isWebUrl,
  tooLongMessage,
} from '@/lib/form-validation';
import { LOGO_MAX_BYTES, fileTooLargeMessage } from '@/lib/upload-limits';
import type { GymDetail } from '@/types/api';

/*
 * These actions return their error instead of throwing it: a thrown action error answers the POST with 500, and
 * Next replaces its message (and drops the API's code) before it reaches the browser.
 * The gym is always the signed-in session's, never one passed in by the browser.
 */

/** What the API's upload endpoints answer when a file is over their limit. */
const HTTP_PAYLOAD_TOO_LARGE = 413;

export async function uploadGymLogo(formData: FormData): Promise<{ url?: string; error?: string }> {
  const cookieStore = await cookies();
  const token = cookieStore.get('access_token')?.value;
  const gymId = await sessionGymId();
  if (!token || !gymId) return { error: SESSION_ENDED };

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose an image to upload.' };
  if (file.size > LOGO_MAX_BYTES) return { error: fileTooLargeMessage(file.size, LOGO_MAX_BYTES) };

  const res = await fetch(`${SERVER_API_URL}/gyms/${gymId}/profile/logo`, {
    method: 'POST',
    headers: { ...(await proxyHeaders()), Authorization: `Bearer ${token}` },
    body: formData,
  });

  if (res.status === HTTP_PAYLOAD_TOO_LARGE) return { error: fileTooLargeMessage(file.size, LOGO_MAX_BYTES) };
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string; code?: string; requestId?: string };
    return { error: formatApiError(body, 'Logo upload failed.') };
  }

  const json = await res.json() as { url: string };
  return { url: json.url };
}

export async function getGymDetail(): Promise<GymDetail> {
  const user = await getSessionUser();
  if (!user) throw new Error('Not authenticated');
  return api.get<GymDetail>(`/gyms/${user.gymId}/detail`);
}

export async function updateGymSchedules(
  schedules: { dayOfWeek: number; openTime: string | null; closeTime: string | null; isClosed: boolean }[],
): Promise<{ error?: string }> {
  const gymId = await sessionGymId();
  if (!gymId) return { error: SESSION_ENDED };
  try {
    await api.patch(`/gyms/${gymId}/schedules`, { schedules });
    return {};
  } catch (err: unknown) {
    if ((err as { code?: string }).code === 'INVALID_SCHEDULE_TIMES')
      return { error: 'On each open day, the closing time must be after the opening time.' };
    return { error: formatApiError(err, 'Failed to save opening hours.') };
  }
}

/** A missing field is left as it is; null clears it. */
interface GymProfileUpdate {
  primaryColor?: string;
  secondaryColor?: string;
  logoUrl?: string | null;
  description?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  facebookUrl?: string | null;
  instagramUrl?: string | null;
}

function profileError(data: GymProfileUpdate): string | null {
  if (data.description && data.description.length > GYM_DESCRIPTION_MAX_LENGTH)
    return tooLongMessage('Description', GYM_DESCRIPTION_MAX_LENGTH);
  if (data.contactEmail && data.contactEmail.length > EMAIL_MAX_LENGTH)
    return tooLongMessage('Email', EMAIL_MAX_LENGTH);
  if (data.contactPhone && (data.contactPhone.length > PHONE_MAX_LENGTH || !isPhone(data.contactPhone)))
    return `Check the phone number. ${PHONE_HINT}.`;
  const links = [
    { label: 'Facebook', url: data.facebookUrl },
    { label: 'Instagram', url: data.instagramUrl },
  ];
  for (const { label, url } of links) {
    if (!url) continue;
    if (!isWebUrl(url)) return `Enter the full ${label} link, starting with https://`;
    if (url.length > PROFILE_URL_MAX_LENGTH) return tooLongMessage(`The ${label} link`, PROFILE_URL_MAX_LENGTH);
  }
  return null;
}

export async function updateGymProfile(data: GymProfileUpdate): Promise<{ error?: string }> {
  const invalid = profileError(data);
  if (invalid) return { error: invalid };
  const gymId = await sessionGymId();
  if (!gymId) return { error: SESSION_ENDED };
  try {
    await api.patch(`/gyms/${gymId}/profile`, data);
    return {};
  } catch (err: unknown) {
    return { error: formatApiError(err, 'Failed to save settings.') };
  }
}
