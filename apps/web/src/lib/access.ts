import { redirect } from 'next/navigation';
import { NAV_GROUPS } from '@/components/layout/nav-items';

const DENIED_PARAM = 'denied';

/** Sends someone without the page's permission to the dashboard, which tells them what happened. */
export function redirectWithoutAccess(path: string): never {
  redirect(`/dashboard?${DENIED_PARAM}=${encodeURIComponent(path)}`);
}

/**
 * The nav label for the page in `?denied=`, e.g. "Settings" for /dashboard/settings or a page under it. Anything
 * else gives null, so a link can't put its own text on the dashboard.
 */
export function deniedPageLabel(path: string | string[] | undefined): string | null {
  // A repeated ?denied= arrives as an array; only a single value is ever ours.
  if (typeof path !== 'string' || !path) return null;
  const item = NAV_GROUPS.flatMap((g) => g.items).find(
    (i) => i.href !== '/dashboard' && (path === i.href || path.startsWith(`${i.href}/`)),
  );
  return item?.label ?? null;
}
