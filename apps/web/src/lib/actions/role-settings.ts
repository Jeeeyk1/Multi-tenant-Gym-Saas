'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { SESSION_ENDED, sessionGymId } from '@/lib/session-gym';

/** Role setting keys are upper-case names such as STAFF_MANAGES_LEADERBOARD. */
const ROLE_SETTING_KEY = /^[A-Z][A-Z0-9_]{0,63}$/;

export interface RoleSetting {
  key: string;
  role: string;
  permission: string;
  label: string;
  description: string;
  enabled: boolean;
  enabledByDefault: boolean;
}

/** A value for one log line: printable ASCII only (no newlines or control characters), and kept short. */
function logSafe(value: string | undefined): string {
  return value ? value.replace(/[^\x20-\x7e]/g, '').slice(0, 64) : 'none';
}

/** The gym comes from the session, never the browser; the API also checks the caller is the owner. */
export async function updateRoleSetting(key: string, enabled: boolean): Promise<{ error?: string }> {
  const gymId = await sessionGymId();
  if (!gymId) return { error: SESSION_ENDED };
  if (typeof key !== 'string' || !ROLE_SETTING_KEY.test(key)) return { error: 'Setting not found.' };
  if (typeof enabled !== 'boolean') return { error: 'Invalid value.' };
  try {
    await api.put(`/gyms/${gymId}/role-settings/${encodeURIComponent(key)}`, { enabled });
    revalidatePath('/dashboard/settings');
    return {};
  } catch (err: unknown) {
    // Only the gym id and the API's own code and request id are logged, never text from the browser.
    const e = err as { code?: string; requestId?: string };
    console.error(`[role-settings] update failed gym=${gymId} code=${logSafe(e.code)} ref=${logSafe(e.requestId)}`);
    return { error: formatApiError(err, 'Could not save this setting.') };
  }
}
