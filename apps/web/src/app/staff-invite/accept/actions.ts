'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import axios from 'axios';
import { authClient } from '@/lib/api';
import { decodeJwt } from '@/lib/utils';
import { SESSION_COOKIE_OPTS, SESSION_USER_COOKIE } from '@/lib/session-cookie';

export interface InvitationPreview {
  gymName: string;
  email: string;
  fullName: string;
  role: string | null;
  expiresAt: string;
  passwordRequired: boolean;
}

/** Why the page can't offer to accept. Codes come from the API. */
export type InvitationProblem =
  | 'STAFF_INVITE_INVALID'
  | 'STAFF_INVITE_EXPIRED'
  | 'STAFF_INVITE_USED'
  | 'SIGNED_IN_AS_DIFFERENT_USER'
  | 'ACCOUNT_INACTIVE'
  | 'STAFF_INACTIVE'
  | 'UNAVAILABLE';

const KNOWN_PROBLEMS = new Set<InvitationProblem>([
  'STAFF_INVITE_INVALID',
  'STAFF_INVITE_EXPIRED',
  'STAFF_INVITE_USED',
  'SIGNED_IN_AS_DIFFERENT_USER',
  'ACCOUNT_INACTIVE',
  'STAFF_INACTIVE',
]);

function problemFrom(err: unknown): InvitationProblem {
  if (!axios.isAxiosError(err) || !err.response) return 'UNAVAILABLE';
  const code = (err.response.data as { code?: string } | undefined)?.code as InvitationProblem | undefined;
  if (code && KNOWN_PROBLEMS.has(code)) return code;
  // 400: the token in the link is malformed.
  if (err.response.status === 400 || err.response.status === 404) return 'STAFF_INVITE_INVALID';
  return 'UNAVAILABLE';
}

const authHeader = (token: string | undefined) => (token ? { Authorization: `Bearer ${token}` } : undefined);

/** The signed-in session's access token if it is still valid. Page renders can't refresh cookies, so no refresh here. */
async function liveAccessToken(): Promise<string | undefined> {
  const token = (await cookies()).get('access_token')?.value;
  if (!token) return undefined;
  const exp = decodeJwt(token).exp as number | undefined;
  return exp && exp * 1000 > Date.now() + 5_000 ? token : undefined;
}

/**
 * For accepting: a valid access token, refreshed when it ran out. A session that can't be refreshed is
 * over, so its cookies are cleared and the person continues signed out.
 */
async function sessionForAccept(): Promise<string | undefined> {
  const live = await liveAccessToken();
  if (live) return live;
  const store = await cookies();
  const refreshToken = store.get('refresh_token')?.value;
  if (!store.get('access_token') && !refreshToken) return undefined;
  if (refreshToken) {
    try {
      const { data } = await authClient.post<{ accessToken: string; refreshToken: string }>('/auth/refresh', { refreshToken });
      store.set('access_token', data.accessToken, SESSION_COOKIE_OPTS);
      store.set('refresh_token', data.refreshToken, SESSION_COOKIE_OPTS);
      return data.accessToken;
    } catch {
      // Falls through: the session is over.
    }
  }
  store.delete('access_token');
  store.delete('refresh_token');
  store.delete(SESSION_USER_COOKIE);
  return undefined;
}

export async function previewInvitation(
  token: string,
): Promise<{ preview: InvitationPreview } | { problem: InvitationProblem }> {
  try {
    const { data } = await authClient.post<InvitationPreview>(
      '/auth/staff-invite/preview',
      { token },
      { headers: authHeader(await liveAccessToken()) },
    );
    return { preview: data };
  } catch (err) {
    return { problem: problemFrom(err) };
  }
}

export async function acceptInvitation(
  token: string,
  _prev: { error: string | null; problem?: InvitationProblem },
  formData: FormData,
): Promise<{ error: string | null; problem?: InvitationProblem }> {
  const password = (formData.get('password') as string | null) || undefined;

  let signIn: { type: 'gym'; code: string };
  try {
    const { data } = await authClient.post<{ signIn: { type: 'gym'; code: string } }>(
      '/auth/staff-invite/accept',
      { token, password },
      { headers: authHeader(await sessionForAccept()) },
    );
    signIn = data.signIn;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) {
      const body = err.response.data as { code?: string; message?: string } | undefined;
      if (body?.code === 'PASSWORD_REQUIRED') return { error: 'Choose a password to finish joining.' };
      if (body?.code === 'ACCOUNT_CHANGED') return { error: 'Your account changed while joining. Reload the page and try again.' };
      if (err.response.status === 400) return { error: body?.message ?? 'Check your password and try again.' };
    }
    return { error: null, problem: problemFrom(err) };
  }

  redirect(`/${encodeURIComponent(signIn.code)}/login?type=gym&joined=1`);
}

/** Signs out of the current session and comes back to the same invitation. */
export async function signOutAndReturn(token: string): Promise<void> {
  const store = await cookies();
  const refreshToken = store.get('refresh_token')?.value;
  if (refreshToken) {
    try {
      await authClient.post('/auth/logout', { refreshToken });
    } catch {
      // best-effort; cookies are cleared regardless
    }
  }
  store.delete('access_token');
  store.delete('refresh_token');
  store.delete(SESSION_USER_COOKIE);
  redirect(`/staff-invite/accept?token=${encodeURIComponent(token)}`);
}
