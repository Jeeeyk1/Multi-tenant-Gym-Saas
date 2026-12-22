import { getSessionUser } from '@/lib/auth';

/** What a server action answers when the session has no gym (signed out, or an org session). */
export const SESSION_ENDED = 'Your session has ended. Sign in again.';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The signed-in session's gym. Server actions use this, never a gym id sent by the browser: anyone can call an
 * action with any arguments.
 */
export async function sessionGymId(): Promise<string | null> {
  return (await getSessionUser())?.gymId || null;
}

/** Ids from the browser or the URL go into API paths only when they are plain UUIDs. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
