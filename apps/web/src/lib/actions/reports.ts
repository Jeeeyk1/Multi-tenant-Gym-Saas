'use server';

import { api } from '@/lib/api';
import { formatApiError } from '@/lib/format-error';
import { actionGym } from '@/lib/session-gym';
import type { CheckinsTrendPoint } from '@/types/api';

/** The ranges the chart offers. */
const TREND_DAYS = [7, 30] as const;

/** The trend for 7 or 30 days, or a message to show; the chart keeps the range it had on an error. */
export async function getCheckinsTrend(days: 7 | 30): Promise<{ points: CheckinsTrendPoint[] } | { error: string }> {
  const t = await actionGym([]);
  if ('error' in t) return t;
  const range = TREND_DAYS.find((d) => d === days);
  if (!range) return { error: 'Choose 7 or 30 days.' };
  try {
    return { points: await api.get<CheckinsTrendPoint[]>(`/gyms/${t.gymId}/reports/checkins-trend?days=${range}`) };
  } catch (err: unknown) {
    return { error: formatApiError(err, "Couldn't load the chart.") };
  }
}
