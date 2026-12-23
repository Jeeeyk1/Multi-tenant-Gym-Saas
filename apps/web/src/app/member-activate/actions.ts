'use server';

import { authClient } from '@/lib/api';
import { passwordLinkError } from '@/lib/password-errors';

export type ActivateMemberState = { error: string | null; success: boolean };

export async function activateMember(
  token: string,
  gymCode: string,
  _prev: ActivateMemberState,
  formData: FormData,
): Promise<ActivateMemberState> {
  const password = (formData.get('password') as string | null) ?? '';

  if (!password || password.length < 8) {
    return { error: 'Password must be at least 8 characters', success: false };
  }

  try {
    await authClient.post('/auth/activate', { token, password });
    return { error: null, success: true };
  } catch (err) {
    return { error: passwordLinkError(err, 'This activation link is invalid or has already been used.', 'Activation failed. Please try again.'), success: false };
  }
}
