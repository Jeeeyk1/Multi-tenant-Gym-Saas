/**
 * Options for the access_token and refresh_token cookies, shared by sign-in (lib/auth.ts) and the token
 * refresh in middleware.ts. The cookies last as long as the refresh token (JWT_REFRESH_EXPIRES_IN, 7 days
 * in the API), so a browser never keeps a session cookie the API would refuse. Each refresh sets them again.
 */
export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export const SESSION_COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_COOKIE_MAX_AGE_SECONDS,
};
