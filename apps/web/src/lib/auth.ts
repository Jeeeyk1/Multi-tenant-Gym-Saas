'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import axios from 'axios';
import { authClient } from './api';
import { decodeJwt, isStaffToken } from './utils';
import { usesWebDashboard } from './roles';
import {
  SESSION_COOKIE_OPTS as COOKIE_OPTS,
  SESSION_USER_COOKIE,
  readSessionUserProfile,
  type SessionUserProfile,
} from './session-cookie';

export async function resolveCode(
  _prev: { error: string | null },
  formData: FormData,
): Promise<{ error: string | null }> {
  const code = (formData.get('code') as string | null)?.trim().toUpperCase() ?? '';

  if (!code) return { error: 'Please enter your gym or organization code' };

  let data: {
    type: 'GYM' | 'ORGANIZATION';
    name: string;
    code?: string;
    slug?: string;
    logoUrl?: string | null;
  };

  try {
    const res = await authClient.post<typeof data>('/auth/resolve-code', { code });
    data = res.data;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      if (err.response?.status === 404) {
        return { error: 'Code not found. Check with your gym and try again.' };
      }
      return { error: 'Could not reach the server. Try again shortly.' };
    }
    return { error: 'Could not reach the server. Try again shortly.' };
  }

  if (data.type === 'GYM') {
    redirect(`/${encodeURIComponent(data.code ?? code)}/login?type=gym`);
  } else {
    redirect(`/${encodeURIComponent(data.slug ?? code)}/login?type=org`);
  }
}

export async function login(
  code: string,
  type: 'gym' | 'org',
  _prev: { error: string | null },
  formData: FormData,
): Promise<{ error: string | null }> {
  const email = (formData.get('email') as string | null)?.trim().toLowerCase() ?? '';
  const password = (formData.get('password') as string | null) ?? '';

  if (!email || !password) return { error: 'Please fill in all fields' };

  const endpoint = type === 'gym' ? '/auth/gym/login' : '/auth/org/login';
  let data: { accessToken: string; refreshToken: string; user?: SessionUserProfile };

  try {
    const payload = type === 'gym' ? { gymCode: code, email, password } : { orgSlug: code, email, password };
    const res = await authClient.post<typeof data>(endpoint, payload);
    data = res.data;
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const body = err.response?.data as { code?: string; message?: string } | undefined;
      if (body?.code === 'INVALID_CREDENTIALS')
        return { error: 'Wrong email or password. Please try again.' };
      if (body?.code === 'MEMBERSHIP_SUSPENDED')
        return { error: 'This account is suspended. Contact your gym.' };
      if (err.response) return { error: body?.message ?? 'Login failed. Please try again.' };
    }
    return { error: 'Could not reach the server. Try again shortly.' };
  }

  const payload = decodeJwt(data.accessToken);

  // Members and trainers use the app, so the browser keeps no session for them, not even an earlier one: on a
  // shared front-desk computer nobody is left signed in.
  if (type === 'gym' && !usesWebDashboard((payload.roles as string[]) ?? [])) {
    await revokeRefreshToken(data.refreshToken);
    await endSession();
    redirect(`/${encodeURIComponent(code)}/not-staff${isStaffToken(payload) ? '?as=trainer' : ''}`);
  }

  const cookieStore = await cookies();
  cookieStore.set('access_token', data.accessToken, COOKIE_OPTS);
  cookieStore.set('refresh_token', data.refreshToken, COOKIE_OPTS);
  if (data.user) {
    const profile: SessionUserProfile = { id: data.user.id, fullName: data.user.fullName, email: data.user.email };
    cookieStore.set(SESSION_USER_COOKIE, JSON.stringify(profile), COOKIE_OPTS);
  } else {
    cookieStore.delete(SESSION_USER_COOKIE);
  }

  redirect(type === 'org' ? '/org' : '/dashboard');
}

async function revokeRefreshToken(refreshToken: string): Promise<void> {
  try {
    await authClient.post('/auth/logout', { refreshToken });
  } catch {
    // best-effort — cookies are cleared regardless
  }
}

/** Revokes the refresh token with the API and clears every session cookie. */
async function endSession(): Promise<void> {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get('refresh_token')?.value;
  if (refreshToken) await revokeRefreshToken(refreshToken);

  cookieStore.delete('access_token');
  cookieStore.delete('refresh_token');
  cookieStore.delete(SESSION_USER_COOKIE);
}

export async function logout(): Promise<void> {
  await endSession();
  redirect('/');
}

/** Sign out from the "use the app" page, back to that gym's sign-in. */
export async function logoutToGymLogin(code: string): Promise<void> {
  await endSession();
  redirect(`/${encodeURIComponent(code)}/login`);
}

export async function getSessionUser(): Promise<{
  id: string;
  email: string;
  fullName: string;
  gymId: string;
  gymCode: string;
  organizationId: string;
  orgRole: string;
  roles: string[];
  permissions: string[];
  type: string;
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('access_token')?.value;
  if (!token) return null;

  const payload = decodeJwt(token);
  if (!payload.sub) return null;

  // The token has no name or email; they come from sign-in, for this same user only.
  const stored = readSessionUserProfile(cookieStore.get(SESSION_USER_COOKIE)?.value);
  const profile = stored?.id === payload.sub ? stored : null;

  return {
    id: payload.sub as string,
    email: profile?.email ?? '',
    fullName: profile?.fullName ?? '',
    gymId: (payload.gymId as string) ?? '',
    gymCode: (payload.gymCode as string) ?? '',
    organizationId: (payload.organizationId as string) ?? '',
    orgRole: (payload.orgRole as string) ?? '',
    roles: (payload.roles as string[]) ?? [],
    permissions: (payload.permissions as string[]) ?? [],
    type: (payload.type as string) ?? 'gym',
  };
}
