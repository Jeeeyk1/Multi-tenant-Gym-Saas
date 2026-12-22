'use server';

import { api } from '@/lib/api';
import { SESSION_ENDED, actionGym } from '@/lib/session-gym';
import type { CheckinsTrendPoint } from '@/types/api';

/** The ranges the chart offers. */
const TREND_DAYS = [7, 30] as const;

/** Throws when the trend can't be loaded; the chart keeps the range it has. */
export async function getCheckinsTrend(days: 7 | 30): Promise<CheckinsTrendPoint[]> {
  const t = await actionGym([]);
  if ('error' in t) throw new Error(SESSION_ENDED);
  const range = TREND_DAYS.find((d) => d === days);
  if (!range) throw new Error('Choose 7 or 30 days.');
  return api.get<CheckinsTrendPoint[]>(`/gyms/${t.gymId}/reports/checkins-trend?days=${range}`);
}
