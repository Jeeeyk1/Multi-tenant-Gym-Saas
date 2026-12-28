import { api, storeTokens, storeSessionUser, clearTokens, getRefreshToken, silentRefresh } from './api';
import type { ResolveCodeResponse, LoginResponse } from '../types';

/** Sign-out waits on the logout call, so it gets a short deadline. */
const LOGOUT_TIMEOUT_MS = 5_000;

export const authService = {
  resolveCode: (code: string) =>
    api.post<ResolveCodeResponse>('/auth/resolve-code', { code }, { authenticated: false }),

  login: async (gymCode: string, email: string, password: string): Promise<LoginResponse> => {
    const res = await api.post<LoginResponse>(
      '/auth/gym/login',
      { gymCode, email, password },
      { authenticated: false },
    );
    await storeTokens(res.accessToken, res.refreshToken);
    await storeSessionUser(res.user);
    return res;
  },

  /**
   * False when the refresh token was rejected (sign out). Throws when the server couldn't be reached or failed, so
   * being offline never signs the member out. Shares api.ts's in-flight refresh, so a rotated token is never re-sent.
   */
  refresh: (): Promise<boolean> => silentRefresh(),

  /**
   * Revokes the refresh token on the API, and deletes this device's push token when there is one, then clears the
   * stored session. Never throws: signing out finishes offline, after the session already ended (no token to send),
   * or when the API refuses. The route needs only the refresh token, so it's sent unauthenticated and an expired
   * access token can't start a refresh mid-sign-out.
   */
  logout: async (pushToken: string | null): Promise<void> => {
    try {
      const refreshToken = await getRefreshToken();
      if (refreshToken) {
        await api.post(
          '/auth/logout',
          pushToken ? { refreshToken, pushToken } : { refreshToken },
          { authenticated: false, timeoutMs: LOGOUT_TIMEOUT_MS },
        );
      }
    } catch {
      // Best effort: the token expires on its own.
    }
    await clearTokens().catch(() => {});
  },

  activate: (token: string, password: string) =>
    api.post('/auth/activate', { token, password }, { authenticated: false }),

  /** Always succeeds (204) whether or not the email has an account; the reset link is emailed. */
  requestPasswordReset: (email: string) =>
    api.post<void>('/auth/forgot-password', { email }, { authenticated: false }),
};

export function decodeJwt(token: string): Record<string, unknown> {
  try {
    const payload = token.split('.')[1];
    const decoded = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decoded);
  } catch {
    return {};
  }
}
