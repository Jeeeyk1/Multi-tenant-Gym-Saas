/**
 * Where the console sends an admin whose token the API refused (401), e.g. after JWT_ADMIN_SECRET is
 * rotated. The cookie still looks valid, so the sign-in page shows the form instead of going to /dashboard.
 */
export const SESSION_ENDED_PATH = '/login?session=ended';

/** Every cookie a console session uses (the names in lib/auth.ts). Cleared when the session has ended. */
export const SESSION_COOKIES = ['admin_token', 'admin_mfa', 'admin_pending_token'] as const;

/** True for the sign-in page reached through SESSION_ENDED_PATH. */
export function isSessionEndedPage(url: URL): boolean {
  return url.pathname === '/login' && url.searchParams.get('session') === 'ended';
}
