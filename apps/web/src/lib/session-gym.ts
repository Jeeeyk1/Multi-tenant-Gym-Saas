import { getSessionUser } from '@/lib/auth';

/** What a server action answers when the session has no gym (signed out, or an org session). */
export const SESSION_ENDED = 'Your session has ended. Sign in again.';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The signed-in session's gym. Server actions use this, never a gym id sent by the browser: anyone can call an
 * action with any arguments.
 */
export async function sessionGymId(): Promise<string | null> {
  // The session's token is decoded here, not verified (the API verifies it), so its gym id is checked too
  // before it goes into a path or a log line.
  const gymId = (await getSessionUser())?.gymId;
  return isUuid(gymId) ? gymId : null;
}

/** Ids from the browser or the URL go into API paths only when they are plain UUIDs. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

/**
 * The gym for a server action: the session's, after every id the browser sent has been checked to be a UUID.
 * The action still puts each id into its API path with `encodeURIComponent`.
 */
export async function actionGym(
  ids: readonly unknown[],
  notFound = 'Not found.',
): Promise<{ gymId: string } | { error: string }> {
  const gymId = await sessionGymId();
  if (!gymId) return { error: SESSION_ENDED };
  if (!ids.every(isUuid)) return { error: notFound };
  return { gymId };
}
