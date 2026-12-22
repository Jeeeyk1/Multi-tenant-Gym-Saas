'use server';

import axios from 'axios';
import { cookies } from 'next/headers';
import { authClient } from '@/lib/api';
import { decodeJwt } from '@/lib/utils';
import { SESSION_COOKIE_OPTS, SESSION_USER_COOKIE } from '@/lib/session-cookie';

export type ChatSocketToken =
  | { status: 'ok'; token: string }
  /** The session is over: the refresh token was refused or there is none. */
  | { status: 'signed-out' }
  /** The API couldn't be reached. Try again later; the session is kept. */
  | { status: 'unavailable' };

/** A token this close to expiry is refreshed first, so the socket isn't closed seconds after connecting. */
const MIN_REMAINING_SECONDS = 60;

/**
 * The access token for the chat socket, read at connect time instead of being rendered into the page.
 * Middleware has already refreshed an expired cookie before this runs; a token about to expire is refreshed
 * here. Only the caller's own session cookie is read, and server actions only accept same-origin calls.
 */
export async function getChatSocketToken(): Promise<ChatSocketToken> {
  const store = await cookies();
  const token = store.get('access_token')?.value;
  if (!token) return { status: 'signed-out' };

  const exp = decodeJwt(token).exp;
  if (typeof exp === 'number' && exp - Date.now() / 1000 > MIN_REMAINING_SECONDS) {
    return { status: 'ok', token };
  }

  const refreshToken = store.get('refresh_token')?.value;
  if (!refreshToken) return { status: 'signed-out' };

  try {
    const { data } = await authClient.post<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
      refreshToken,
    });
    store.set('access_token', data.accessToken, SESSION_COOKIE_OPTS);
    store.set('refresh_token', data.refreshToken, SESSION_COOKIE_OPTS);
    return { status: 'ok', token: data.accessToken };
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    if (status === 401 || status === 403) {
      store.delete('access_token');
      store.delete('refresh_token');
      store.delete(SESSION_USER_COOKIE);
      return { status: 'signed-out' };
    }
    return { status: 'unavailable' };
  }
}
