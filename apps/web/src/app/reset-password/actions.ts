'use server';

import { redirect } from 'next/navigation';
import { authClient } from '@/lib/api';
import { passwordLinkError } from '@/lib/password-errors';

export async function resetPassword(
  token: string,
  _prev: { error: string | null },
  formData: FormData,
): Promise<{ error: string | null }> {
  const password = (formData.get('password') as string | null) ?? '';

  if (!password || password.length < 8) {
    return { error: 'Password must be at least 8 characters' };
  }

  try {
    await authClient.post('/auth/reset-password', { token, password });
  } catch (err) {
    return { error: passwordLinkError(err, 'This reset link is invalid or has expired. Please request a new one.', 'Reset failed. Please try again.') };
  }

  redirect('/?reset=1');
}
