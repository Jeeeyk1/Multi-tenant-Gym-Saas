'use server';

import { redirect } from 'next/navigation';
import { authClient } from '@/lib/api';
import { passwordLinkError } from '@/lib/password-errors';

export async function activateAccount(
  token: string,
  _prev: { error: string | null },
  formData: FormData,
): Promise<{ error: string | null }> {
  const password = (formData.get('password') as string | null) ?? '';

  if (!password || password.length < 8) {
    return { error: 'Password must be at least 8 characters' };
  }

  let signIn: { type: 'gym' | 'org'; code: string } | null = null;
  try {
    const { data } = await authClient.post<{ signIn: { type: 'gym' | 'org'; code: string } | null }>(
      '/auth/activate',
      { token, password },
    );
    signIn = data?.signIn ?? null;
  } catch (err) {
    return { error: passwordLinkError(err, 'This activation link is invalid or has already been used.', 'Activation failed. Please try again.') };
  }

  // Straight to the right sign-in page; the code step only when we don't know it.
  if (signIn) redirect(`/${encodeURIComponent(signIn.code)}/login?type=${signIn.type}&activated=1`);
  redirect('/?activated=1');
}
