/**
 * Options for the access_token and refresh_token cookies, shared by sign-in (lib/auth.ts) and the token
 * refresh in middleware.ts. The cookies last as long as the refresh token (JWT_REFRESH_EXPIRES_IN, 7 days
 * in the API), so a browser never keeps a session cookie the API would refuse. Each refresh sets them again.
 */
export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

/**
 * Who signed in (`{ id, fullName, email }` from the sign-in response), for the sidebar and greeting: the access
 * token carries ids, roles and permissions only. Display only; `getSessionUser` uses it when its id matches the
 * access token's subject. Same options and lifetime as the session cookies.
 */
export const SESSION_USER_COOKIE = 'session_user';

export interface SessionUserProfile {
  id: string;
  fullName: string;
  email: string;
}

export function readSessionUserProfile(value: string | undefined): SessionUserProfile | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<SessionUserProfile>;
    if (typeof parsed.id !== 'string') return null;
    return {
      id: parsed.id,
      fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
      email: typeof parsed.email === 'string' ? parsed.email : '',
    };
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
};
